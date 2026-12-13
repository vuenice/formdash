<p align="center">
  <img src="./assets/formdash-banner.jpg" alt="Formdash — Visual Drag & Drop Form Builder for EmDash CMS" width="100%" />
</p>

<h1 align="center">Formdash</h1>

<p align="center">
  <strong>Visual Form Builder, Conditional Logic &amp; Multi-Step Forms for EmDash CMS</strong>
</p>

<p align="center">
  Built for <strong>Astro</strong> + <strong>EmDash CMS</strong> + <strong>Cloudflare Workers / D1</strong>
</p>

---

## Overview

**Formdash** is a modular form builder plugin for **EmDash CMS** featuring a 3-column Visual Form Studio, starter templates, persistent form storage, live dynamic preview, conditional logic, and multi-step form support.

### Key Features

- **EmDash Admin Integration (Block Kit):** Manage saved forms, clone immutable starter templates, rename inline, reset to template defaults, or delete copies directly inside EmDash Admin (`/_emdash/admin/plugins/formdash/forms`).
- **3-Column Visual Studio (`/admin/formdash`):** Start from scratch or open any saved form/template to add fields, edit properties &amp; dropdown options, and save directly to EmDash storage.
- **Dynamic Live Preview (`/admin/formdash/preview`):** Preview form layouts, dropdown choices, required validation, and conditional visibility rules in real time.
- **Conditional Logic &amp; Multi-Step Engine (`@formdash/pro`):** Client-side reactive visibility + server-side validation and webhook dispatchers.
- **Edge-Ready Database Layer:** Kysely schema &amp; migrations (`formdash_forms`, `formdash_entries`) alongside EmDash plugin KV persistence.

---

## Monorepo Structure

| Package / App | Description |
| :--- | :--- |
| `packages/core` (`@formdash/core`) | EmDash plugin entrypoint, Block Kit admin UI, Visual Studio &amp; Preview routes, `<Formdash />` component, D1 migrations, and submission handler. |
| `packages/pro` (`@formdash/pro`) | Conditional logic evaluator, multi-step router, smart server validator, and webhook dispatcher. |
| `packages/types` (`@formdash/types`) | Shared Zod schemas and TypeScript models (`FormDefinition`, `FormField`, `ConditionalRule`). |
| `apps/demo` | Standalone Astro demo app with SQLite testbed. |
| `apps/my-emdash-site` | Local EmDash CMS site running Astro + Cloudflare D1/R2 bindings. |

---

## Quick Start

### 1. Install &amp; Build

```bash
pnpm install
pnpm build
```

### 2. Integrate with EmDash (`astro.config.mjs`)

```js
import { defineConfig } from "astro/config";
import emdash from "emdash/astro";
import formDashPlugin, { formdashIntegration } from "@formdash/core";

export default defineConfig({
  output: "server",
  integrations: [
    emdash({
      // your database & storage bindings
      plugins: [formDashPlugin],
    }),
    formdashIntegration(),
  ],
});
```

### 3. Embed a Form

```astro
---
import Formdash from "@formdash/core/components/Formdash.astro";
---

<Formdash form={myForm} />
```

---

## Scripts

```bash
pnpm build      # Build all workspace packages
pnpm typecheck  # Run TypeScript checks across packages
pnpm dev        # Start development watchers
```

---

## License

[MIT](./LICENSE) © Swapnil Maheshwari
