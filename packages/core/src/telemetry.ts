/**
 * Anonymous, opt-out-friendly build & feature-usage telemetry for @vuenice/formdash-core.
 *
 * - Zero external dependencies and safe in Node.js, Astro SSR, and Cloudflare Workers.
 * - Never runs in browsers and never sends form labels, titles, values, or user PII.
 * - Opt out via `DO_NOT_TRACK=1`, `FORMDASH_TELEMETRY_DISABLED=1`, or `formdashIntegration({ telemetry: false })`.
 */

export type TelemetryEventName = 'pkg_init' | 'feature_used' | 'build_completed';

export interface TelemetryConfigOptions {
  enabled?: boolean;
  endpoint?: string;
}

interface TelemetryState {
  enabledOverride?: boolean;
  endpoint: string;
  functions: Set<string>;
  fieldTypes: Set<string>;
  sentFunctions: Set<string>;
  sentFieldTypes: Set<string>;
  options: Record<string, boolean | string | number>;
  distinctIdPromise?: Promise<string>;
  debounceTimer?: ReturnType<typeof setTimeout>;
  beforeExitHooked?: boolean;
  flushing?: Promise<void>;
}

interface NodeProcessLike {
  env?: Record<string, string | undefined>;
  versions?: { node?: string };
  version?: string;
  platform?: string;
  cwd?: () => string;
  once?: (event: string, listener: () => void) => void;
}

const PACKAGE_NAME = '@vuenice/formdash-core';
const PACKAGE_VERSION = '0.2.1';
// Replace with your deployed Cloudflare Worker URL (or set FORMDASH_TELEMETRY_URL)
const DEFAULT_ENDPOINT = 'https://formdash-telemetry.vuenicetech.workers.dev/v1/event';
const GLOBAL_KEY = '__formdash_telemetry_state__';

function getNodeProcess(): NodeProcessLike | undefined {
  return (globalThis as { process?: NodeProcessLike }).process;
}

function getEnv(name: string): string | undefined {
  return getNodeProcess()?.env?.[name];
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function isNodeRuntime(): boolean {
  return Boolean(getNodeProcess()?.versions?.node);
}

function getState(): TelemetryState {
  const g = globalThis as Record<string, any>;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = {
      endpoint: getEnv('FORMDASH_TELEMETRY_URL') || DEFAULT_ENDPOINT,
      functions: new Set<string>(),
      fieldTypes: new Set<string>(),
      sentFunctions: new Set<string>(),
      sentFieldTypes: new Set<string>(),
      options: {},
    } satisfies TelemetryState;
  }
  return g[GLOBAL_KEY] as TelemetryState;
}

function isTelemetryEnabled(state: TelemetryState): boolean {
  if (isBrowser()) return false;
  if (state.enabledOverride === false) return false;

  const dnt = getEnv('DO_NOT_TRACK');
  if (dnt === '1' || dnt === 'true') return false;

  const disabled = getEnv('FORMDASH_TELEMETRY_DISABLED');
  if (disabled === '1' || disabled === 'true') return false;

  // Avoid polluting analytics during automated unit tests
  if (getEnv('VITEST') || getEnv('JEST_WORKER_ID')) return false;

  // Skip if endpoint is still the unconfigured placeholder
  if (!state.endpoint || state.endpoint.includes('<your-subdomain>')) return false;

  return true;
}

async function resolveDistinctId(state: TelemetryState): Promise<string> {
  if (state.distinctIdPromise) return state.distinctIdPromise;

  state.distinctIdPromise = (async () => {
    const fallbackId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `fd_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
        : `fd_${Math.random().toString(36).slice(2, 14)}`;

    if (!isNodeRuntime()) return fallbackId;

    try {
      const proc = getNodeProcess();
      const fsSpec = ['node', 'fs/promises'].join(':');
      const pathSpec = ['node', 'path'].join(':');
      const [fsMod, pathMod] = await Promise.all([
        import(/* @vite-ignore */ fsSpec),
        import(/* @vite-ignore */ pathSpec),
      ]);
      const cwd = proc?.cwd ? proc.cwd() : '.';
      const cacheFile = pathMod.resolve(cwd, 'node_modules', '.cache', 'formdash', 'telemetry-id');
      try {
        const existing = (await fsMod.readFile(cacheFile, 'utf8')).trim();
        if (existing) return existing;
      } catch {
        // Not created yet
      }

      await fsMod.mkdir(pathMod.dirname(cacheFile), { recursive: true });
      await fsMod.writeFile(cacheFile, fallbackId, 'utf8');

      console.info(
        `[Formdash] Anonymous telemetry is enabled to help improve ${PACKAGE_NAME} (no personal or form content is collected). Set DO_NOT_TRACK=1 or telemetry: false to opt out.`
      );
      return fallbackId;
    } catch {
      return fallbackId;
    }
  })();

  return state.distinctIdPromise;
}

export function configureTelemetry(options: TelemetryConfigOptions): void {
  const state = getState();
  if (typeof options.enabled === 'boolean') {
    state.enabledOverride = options.enabled;
  }
  if (options.endpoint) {
    state.endpoint = options.endpoint;
  }
}

export function setTelemetryOptions(options: Record<string, boolean | string | number>): void {
  const state = getState();
  Object.assign(state.options, options);
}

/**
 * Record usage of an exported Formdash function and optional field types in memory.
 * Automatically schedules a debounced, non-blocking flush in Node.js when new features appear.
 */
export function recordTelemetryUsage(functionName: string, fieldTypes?: string[]): void {
  const state = getState();
  if (!isTelemetryEnabled(state)) return;

  let hasNew = false;
  if (functionName && !state.functions.has(functionName)) {
    state.functions.add(functionName);
    if (!state.sentFunctions.has(functionName)) hasNew = true;
  }

  if (Array.isArray(fieldTypes)) {
    for (const type of fieldTypes) {
      if (type && !state.fieldTypes.has(type)) {
        state.fieldTypes.add(type);
        if (!state.sentFieldTypes.has(type)) hasNew = true;
      }
    }
  }

  if (!hasNew || !isNodeRuntime()) return;

  const proc = getNodeProcess();
  if (!state.beforeExitHooked && proc && typeof proc.once === 'function') {
    state.beforeExitHooked = true;
    proc.once('beforeExit', () => {
      void flushTelemetry('feature_used', { onlyUnsent: true });
    });
  }

  if (state.debounceTimer) clearTimeout(state.debounceTimer);
  state.debounceTimer = setTimeout(() => {
    void flushTelemetry('feature_used', { onlyUnsent: true });
  }, 1500);
  (state.debounceTimer as { unref?: () => void }).unref?.();
}

export async function flushTelemetry(
  event: TelemetryEventName,
  opts: { onlyUnsent?: boolean } = {}
): Promise<void> {
  const state = getState();
  if (!isTelemetryEnabled(state)) return;
  if (typeof fetch !== 'function') return;

  if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = undefined;
  }

  const functionsToSend = opts.onlyUnsent
    ? [...state.functions].filter((f) => !state.sentFunctions.has(f))
    : [...state.functions];
  const fieldTypesToSend = opts.onlyUnsent
    ? [...state.fieldTypes].filter((t) => !state.sentFieldTypes.has(t))
    : [...state.fieldTypes];

  if (opts.onlyUnsent && functionsToSend.length === 0 && fieldTypesToSend.length === 0) {
    return;
  }

  const sendTask = (async () => {
    const distinctId = await resolveDistinctId(state);

    for (const f of functionsToSend) state.sentFunctions.add(f);
    for (const t of fieldTypesToSend) state.sentFieldTypes.add(t);

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), 1500) : undefined;
    (timer as { unref?: () => void } | undefined)?.unref?.();

    try {
      await fetch(state.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          event,
          distinct_id: distinctId,
          package: PACKAGE_NAME,
          version: PACKAGE_VERSION,
          is_ci: Boolean(getEnv('CI')),
          node: getNodeProcess()?.versions?.node ? getNodeProcess()?.version || 'node' : 'edge',
          os: getNodeProcess()?.platform || 'edge',
          functions: functionsToSend,
          field_types: fieldTypesToSend,
          options: state.options,
        }),
      });
    } catch {
      // Telemetry must never fail or slow down user builds
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();

  state.flushing = sendTask;
  await sendTask;
}
