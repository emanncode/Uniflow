# Uniflow

Uniflow is in a design-first rebuild.

On 2026-12-19 the owner directed removal of the legacy mobile and web frontend implementations. They are not a visual, structural, or implementation baseline. Approved product, workflow, architecture, and design decisions live in Notion and the Pencil files in `design/`.

## Current repository scope

- `design/` — reference, component, wireframe, and screen canvases.
- `docs/` — local technical notes that need to sit beside the repository.
- `uniflow-app/supabase/` — existing database and RLS SQL. These files are retained; they are not a frontend implementation.
- `uniflow-web/` — server-side API route handlers, server utilities, and tests retained for backend security and contract verification.

## What is not present

- No mobile screens, components, hooks, stores, theme, or app configuration.
- No web pages, layouts, styles, components, client hooks, or client utilities.
- No approved frontend implementation.

Do not recreate UI from the removed code. Implement only screens and components that pass the design review gates and are explicitly approved.

## Backend checks

```bash
cd uniflow-web
npm install
npm test
npx tsc --noEmit
npm run build
```

The test suite uses mocked Supabase, auth, email, and rate-limit dependencies. It does not prove production database constraints, deployed RLS, provider delivery, or runtime behavior.

## Canonical references

- [UniFlow Product & System Knowledge](https://app.notion.com/p/423062dc049a81b586aaf74fc21d22f1)
- [Design System Plan](https://app.notion.com/p/423062dc049a81d59b20d0974b5141f3)
- [System Architecture & Workflow Reference](https://app.notion.com/p/423062dc049a81ca988bffddf45f00da)
- [Linear — AllOnUniflow](https://linear.app/emanncode/project/allonuniflow-39cc51bd8d33)
