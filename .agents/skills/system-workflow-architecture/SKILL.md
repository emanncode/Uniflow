---
name: system-workflow-architecture
description: UniFlow-specific supplement to the shared system-workflow-architecture skill. Use for UniFlow's canonical architecture sources, authorization constraints, and product-specific handoff details.
---

# UniFlow System Workflow Architecture — Project Supplement

The shared [`system-workflow-architecture`](../../../../.agents/skills/system-workflow-architecture/SKILL.md) skill owns the reusable review and documentation method. The shared [`end-to-end-project-workflow`](../../../../.agents/skills/end-to-end-project-workflow/SKILL.md) owns lifecycle coordination. This file adds only UniFlow-specific source locations and engineering constraints; do not copy the shared lifecycle, generic diagram guidance, or reusable prompt here.

## Canonical UniFlow sources

- [UniFlow Product & System Knowledge](https://app.notion.com/p/423062dc049a81b586aaf74fc21d22f1)
- [Workflow Review & Product Decisions](https://app.notion.com/p/423062dc049a814e9d2ec237ddf05ace)
- [System Architecture & Workflow Reference](https://app.notion.com/p/423062dc049a81ca988bffddf45f00da)
- [UML Guide & Architecture Reading Guide](https://app.notion.com/p/423062dc049a8161a9c5dc0b47318f5e)

The Notion pages are the durable product/system record. Repository code, checked-in migrations, and runtime checks are separate evidence. The current workflow decisions and architecture status must be read from those pages rather than inferred from old screens or a past review snapshot.

## UniFlow-specific architecture constraints

- Before changing an API, backend service, database model, RLS/Storage policy, integration, authorization boundary, or system route, read the canonical System Architecture & Workflow Reference and relevant workflow decisions.
- Keep role permissions and tenant/scope checks at the API or database authorization boundary. A route, page, proxy, or UI guard alone does not authorize a privileged operation.
- For any privileged service-role operation, document caller authentication, role and tenant authorization, input validation, state effects, failure handling, and idempotency before implementation.
- If repository SQL, deployed schema, migration history, or production policy cannot be checked, state that limit; do not claim production security or deployment conformance from static documentation.
- When owner-approved workflow changes, update the canonical Notion workflow and architecture references together. Keep project-local files limited to code-coupled setup, runbooks, or implementation notes that need to live beside code; link to Notion rather than restoring full duplicate product documents.

## Shared reusable method

Use the prompt and diagram guidance in the shared skill's `references/` directory. The former UniFlow-local copies under `docs/prompts/` and `docs/` were migrated out of the repository; do not recreate them as project-local workflow copies.
