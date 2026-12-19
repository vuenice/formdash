<p align="center">
  <img src="./assets/formdash-banner.jpg" alt="Formdash — Visual Drag & Drop Form Builder for EmDash CMS" width="100%" />
</p>

<h1 align="center">Formdash</h1>

<p align="center">
  <strong>Visual Form Builder &amp; EmDash CMS Plugin for Astro</strong>
</p>

<p align="center">
  Built for <strong>Astro</strong> + <strong>EmDash CMS</strong> + <strong>Cloudflare Workers / D1</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@vuenice/formdash-core"><img src="https://img.shields.io/npm/v/@vuenice/formdash-core.svg" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/@vuenice/formdash-core"><img src="https://img.shields.io/npm/dm/@vuenice/formdash-core.svg" alt="npm downloads" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
</p>

---

## Overview

**Formdash** is a modular form builder plugin for **EmDash CMS** featuring a 3-column Visual Form Studio, starter templates, persistent form storage, live dynamic preview, and server-side submission handling.

> **Note:** The root repository is a private monorepo workspace and is not published to npm. Only `@vuenice/formdash-core` and `@formdash/types` are published as npm packages from this repository.

### Key Features

- **EmDash Admin Integration (Block Kit):** Manage saved forms, clone immutable starter templates, rename inline, reset to template defaults, or delete copies directly inside EmDash Admin (`/_emdash/admin/plugins/formdash/forms`).
- **3-Column Visual Studio (`/admin/formdash`):** Start from scratch or open any saved form/template to add fields, edit properties &amp; dropdown options, and save directly to EmDash storage.
- **Dynamic Live Preview (`/admin/formdash/preview`):** Preview form layouts, dropdown choices, required validation, and conditional visibility rules in real time.
- **Astro Auto-Route Injection:** `formdashIntegration()` automatically mounts `/admin/formdash` and `/admin/formdash/preview` in your Astro app.
- **Edge-Ready Database Layer:** Kysely schema &amp; migrations (`formdash_forms`, `formdash_entries`) alongside EmDash plugin KV persistence.

---

## Packages &amp; Repository Structure

| Path / Package | Published to npm | Description |
| :--- | :---: | :--- |
| [`@vuenice/formdash-core`](./packages/core) | Yes | EmDash plugin entrypoint, Block Kit admin UI, Visual Studio &amp; Preview routes, `<Formdash />` component, D1 migrations, submission validator/handler, and opt-out telemetry. |
| [`@formdash/types`](./packages/types) | Yes | Shared Zod schemas and TypeScript models (`FormDefinition`, `FormField`, `ConditionalRule`, `FormSubmissionEntry`). |
| [`workers/telemetry`](./workers/telemetry) | No | Cloudflare Worker proxy forwarding anonymous telemetry to PostHog (EU) and syncing daily npm download counts via Cron Trigger. |

---

## Quick Start

### 1. Install in Your EmDash Project

```bash
pnpm add @vuenice/formdash-core @formdash/types
# or
npm install @vuenice/formdash-core @formdash/types
```

### 2. Integrate with EmDash (`astro.config.mjs`)

```js
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import emdash from "emdash/astro";
import { d1, r2 } from "@emdash-cms/cloudflare";
import formdashPlugin, { formdashIntegration } from "@vuenice/formdash-core";

export default defineConfig({
  output: "server",
  adapter: cloudflare(),
  integrations: [
    react(),
    emdash({
      database: d1({ binding: "DB" }),
      storage: r2({ binding: "MEDIA" }),
      plugins: [formdashPlugin],
    }),
    formdashIntegration(), // Auto-injects /admin/formdash & /admin/formdash/preview
  ],
});
```

### 3. Embed a Form &amp; Handle Submissions

Render a form on any Astro page:

```astro
---
import Formdash from "@vuenice/formdash-core/components/Formdash.astro";
import { basicContactForm } from "@vuenice/formdash-core";
---

<Formdash form={basicContactForm} themeColor="#111827" />
```

Create an API endpoint at `src/pages/api/formdash/submit.ts`:

```ts
import type { APIRoute } from "astro";
import { handleFormDashSubmit } from "@vuenice/formdash-core";

export const POST: APIRoute = async ({ request, locals }) => {
  const db = (locals as any).db;
  return handleFormDashSubmit(request, db);
};
```

---

## Telemetry &amp; Data Declaration

To understand which features and field types developers rely on most (and prioritize fixes and improvements), `@vuenice/formdash-core` sends minimal, anonymous usage telemetry during Node.js builds/plugin usage.

### What Data Is Collected

| Field | Example Value | Purpose |
| :--- | :--- | :--- |
| `event` | `"pkg_init"`, `"feature_used"`, `"build_completed"` | Track lifecycle stage (`init` → `feature` → `build`) |
| `distinct_id` | `"fd_a1b2c3d4e5f6..."` | Random anonymous ID cached in `node_modules/.cache/formdash/telemetry-id` (not linked to any user/git identity) |
| `package` &amp; `version` | `"@vuenice/formdash-core"`, `"0.2.1"` | Identify which package version is in use |
| `is_ci` | `true` / `false` | Distinguish CI builds from local developer usage |
| `node` &amp; `os` | `"v22.11.0"`, `"win32"` / `"linux"` | Understand runtime &amp; OS compatibility |
| `functions` | `["formdashIntegration", "validateSubmission"]` | See which exported Formdash functions are used |
| `field_types` | `["text", "email", "select"]` | See which form field types are used |
| `options` | `{ "customStudioRoute": false, "customPreviewRoute": false }` | Boolean flags showing whether custom route options were passed |

### What Is Never Collected

- **No Personal or Project Secrets:** Never collects form titles, field labels, placeholders, user submissions, emails, environment variables, file paths, git remotes, or site URLs.
- **No IP Storage or Geolocation:** Events are proxied through our Cloudflare Worker (`workers/telemetry`), which explicitly strips IP tracking (`$geoip_disable: true`, `$ip: null`) before forwarding to PostHog EU.
- **No Browser or Test Execution:** Never executes in end-user browsers and automatically skips `VITEST` / `JEST_WORKER_ID` test runs.
- **Non-Blocking:** Uses a 1.5s timeout and silently ignores network errors so it never slows down or breaks your build.

### How to Opt Out

You can disable telemetry completely at any time using any of these methods:

1. **Integration option:**
   ```js
   formdashIntegration({ telemetry: false })
   ```
2. **Environment variable (standard Do Not Track):**
   ```bash
   DO_NOT_TRACK=1
   # or
   FORMDASH_TELEMETRY_DISABLED=1
   ```

---

## Monorepo Development

```bash
pnpm install    # Install workspace dependencies
pnpm build      # Build all packages
pnpm typecheck  # Run TypeScript checks across packages
pnpm dev        # Start development watchers
```

---

## License

[MIT](./LICENSE) © [Swapnil Maheshwari](https://github.com/Swapnil-Maheshwari)
