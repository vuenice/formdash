import { configureTelemetry, flushTelemetry, recordTelemetryUsage, setTelemetryOptions } from './telemetry.js';

export interface FormdashIntegrationOptions {
  /** Route pattern for Formdash Visual Studio. Defaults to '/admin/formdash' */
  studioRoute?: string;
  /** Route pattern for Formdash Live Preview. Defaults to '/admin/formdash/preview' */
  previewRoute?: string;
  /** Set to false to disable anonymous build & feature telemetry */
  telemetry?: boolean;
  /** Optional custom telemetry ingestion endpoint */
  telemetryEndpoint?: string;
}

export interface InjectedRoute {
  pattern: string;
  entrypoint: string;
  prerender?: boolean;
}

export interface AstroConfigSetupOptions {
  injectRoute: (route: InjectedRoute) => void;
  [key: string]: any;
}

export interface AstroIntegration {
  name: string;
  hooks: {
    'astro:config:setup'?: (options: AstroConfigSetupOptions) => void | Promise<void>;
    'astro:build:done'?: () => void | Promise<void>;
    [key: string]: any;
  };
}

/**
 * Astro Integration that auto-injects Formdash Studio & Preview routes into any Astro/EmDash project.
 */
export function formdashIntegration(options: FormdashIntegrationOptions = {}): AstroIntegration {
  const studioRoute = options.studioRoute || '/admin/formdash';
  const previewRoute = options.previewRoute || '/admin/formdash/preview';

  return {
    name: '@vuenice/formdash-core',
    hooks: {
      'astro:config:setup': ({ injectRoute }: AstroConfigSetupOptions) => {
        configureTelemetry({
          enabled: options.telemetry,
          endpoint: options.telemetryEndpoint,
        });
        setTelemetryOptions({
          customStudioRoute: Boolean(options.studioRoute),
          customPreviewRoute: Boolean(options.previewRoute),
        });
        recordTelemetryUsage('formdashIntegration');
        void flushTelemetry('pkg_init');

        // 1. Auto-inject Formdash Studio
        injectRoute({
          pattern: studioRoute,
          entrypoint: '@vuenice/formdash-core/pages/formdash.astro',
          prerender: false,
        });

        // 2. Auto-inject Formdash Live Preview
        injectRoute({
          pattern: previewRoute,
          entrypoint: '@vuenice/formdash-core/pages/formdash/preview.astro',
          prerender: false,
        });
      },
      'astro:build:done': async () => {
        await flushTelemetry('build_completed');
      },
    },
  };
}

export const formdashAstro = formdashIntegration;
export const formdash = formdashIntegration;
