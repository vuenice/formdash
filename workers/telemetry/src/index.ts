export interface Env {
  POSTHOG_API_KEY: string;
  POSTHOG_HOST?: string;
  NPM_PACKAGE?: string;
  SYNC_SECRET?: string;
}

interface TelemetryPayload {
  event: 'pkg_init' | 'feature_used' | 'build_completed';
  distinct_id: string;
  package?: string;
  version?: string;
  is_ci?: boolean;
  node?: string;
  os?: string;
  functions?: string[];
  field_types?: string[];
  options?: Record<string, boolean | string | number>;
}

const ALLOWED_EVENTS = new Set(['pkg_init', 'feature_used', 'build_completed']);
const MAX_ARRAY_ITEMS = 50;
const MAX_STR_LEN = 80;

function sanitizeList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const item of items) {
    if (typeof item === 'string' && item.length > 0 && item.length <= MAX_STR_LEN) {
      out.push(item);
      if (out.length >= MAX_ARRAY_ITEMS) break;
    }
  }
  return [...new Set(out)];
}

async function sendToPostHog(env: Env, batch: Array<Record<string, unknown>>): Promise<Response> {
  if (!env.POSTHOG_API_KEY) {
    return new Response(JSON.stringify({ ok: false, error: 'POSTHOG_API_KEY not configured' }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }

  const host = (env.POSTHOG_HOST || 'https://us.i.posthog.com').replace(/\/+$/, '');
  const res = await fetch(`${host}/batch/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: env.POSTHOG_API_KEY,
      batch,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return new Response(JSON.stringify({ ok: false, upstreamStatus: res.status, text }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, events: batch.length }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

async function syncNpmDownloads(env: Env): Promise<{ ok: boolean; downloads?: number; date?: string; error?: string }> {
  const pkg = env.NPM_PACKAGE || '@vuenice/formdash-core';
  const npmUrl = `https://api.npmjs.org/downloads/point/last-day/${encodeURIComponent(pkg)}`;

  const npmRes = await fetch(npmUrl, {
    headers: { 'user-agent': 'formdash-telemetry-worker' },
  });

  if (!npmRes.ok) {
    return { ok: false, error: `npm API returned ${npmRes.status}` };
  }

  const data = (await npmRes.json()) as {
    downloads: number;
    start: string;
    end: string;
    package: string;
  };

  const phRes = await sendToPostHog(env, [
    {
      event: 'npm_daily_downloads',
      distinct_id: `npm:${data.package || pkg}`,
      timestamp: `${data.end}T23:59:59.000Z`,
      properties: {
        $geoip_disable: true,
        $ip: null,
        package: data.package || pkg,
        downloads: Number(data.downloads) || 0,
        period_start: data.start,
        period_end: data.end,
      },
    },
  ]);

  if (!phRes.ok) {
    return { ok: false, error: 'Failed to forward npm downloads to PostHog' };
  }

  return { ok: true, downloads: data.downloads, date: data.end };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (request.method === 'POST' && url.pathname === '/v1/sync-downloads') {
      if (env.SYNC_SECRET) {
        const auth = request.headers.get('authorization');
        if (auth !== `Bearer ${env.SYNC_SECRET}`) {
          return new Response('Unauthorized', { status: 401 });
        }
      }
      const result = await syncNpmDownloads(env);
      return new Response(JSON.stringify(result), {
        status: result.ok ? 200 : 502,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (request.method === 'POST' && url.pathname === '/v1/event') {
      const contentLength = Number(request.headers.get('content-length') || 0);
      if (contentLength > 16_384) {
        return new Response('Payload too large', { status: 413 });
      }

      let body: TelemetryPayload;
      try {
        body = (await request.json()) as TelemetryPayload;
      } catch {
        return new Response('Invalid JSON', { status: 400 });
      }

      if (
        !body ||
        !ALLOWED_EVENTS.has(body.event) ||
        typeof body.distinct_id !== 'string' ||
        body.distinct_id.length < 3 ||
        body.distinct_id.length > 100
      ) {
        return new Response('Invalid telemetry payload', { status: 400 });
      }

      const functions = sanitizeList(body.functions);
      const fieldTypes = sanitizeList(body.field_types);
      const version = typeof body.version === 'string' ? body.version.slice(0, 32) : 'unknown';
      const pkg = typeof body.package === 'string' ? body.package.slice(0, 80) : '@vuenice/formdash-core';
      const isCi = Boolean(body.is_ci);

      const baseProps = {
        $geoip_disable: true,
        $ip: null,
        package: pkg,
        version,
        is_ci: isCi,
        node: typeof body.node === 'string' ? body.node.slice(0, 32) : 'unknown',
        os: typeof body.os === 'string' ? body.os.slice(0, 32) : 'unknown',
      };

      const batch: Array<Record<string, unknown>> = [
        {
          event: body.event,
          distinct_id: body.distinct_id,
          properties: {
            ...baseProps,
            functions,
            field_types: fieldTypes,
            ...(body.options && typeof body.options === 'object' ? body.options : {}),
          },
        },
      ];

      // Emit flattened events so PostHog Bar/Pie breakdowns work without array unnesting
      for (const fn of functions) {
        batch.push({
          event: 'formdash_function_used',
          distinct_id: body.distinct_id,
          properties: {
            ...baseProps,
            function_name: fn,
          },
        });
      }

      for (const ft of fieldTypes) {
        batch.push({
          event: 'formdash_field_used',
          distinct_id: body.distinct_id,
          properties: {
            ...baseProps,
            field_type: ft,
          },
        });
      }

      // Send synchronously or via waitUntil; waiting here returns clear status during testing
      const result = await sendToPostHog(env, batch);
      return result;
    }

    return new Response('Not Found', { status: 404 });
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(syncNpmDownloads(env));
  },
};
