---
name: system-workflow-architecture
description: Review or define a product's end-to-end workflows and turn confirmed decisions into an evidence-labeled system architecture reference with fit-for-purpose UML diagrams, API boundaries, authorization rules, and explanatory text. Use before backend or API design when workflows are incomplete or need a canonical reference.
---

# System Workflow Architecture

This UniFlow specialization adds project-specific links and backend-boundary detail to the shared [system-workflow-architecture skill](../../../../.agents/skills/system-workflow-architecture/SKILL.md). Follow the shared workflow for mode selection, evidence labels, canonical documents, and diagram accuracy; use the local references below for UniFlow-specific context. Keep UniFlow decisions and routes out of the shared skill.

Use this skill when the task is to understand, define, review, or document how a product works across actors, applications, APIs, data, permissions, integrations, and lifecycle states.

## Workflow

1. For substantial, multi-step definition work, first state a concise plan in native planning mode when available and keep the task in planning until approved or directly authorized. A request to continue already-agreed work is authorization; do not add redundant confirmation steps. If native planning is unavailable, state the plan before acting.
2. Read the applicable `AGENTS.md`, README, product workflow docs, current architecture docs, and relevant source/configuration. Preserve unrelated work. Treat code as evidence of current behavior, not automatic proof of intended product behavior.
3. Separate **confirmed product rules**, **inferences/assumptions**, **unresolved decisions**, **implemented behavior**, **unsupported behavior**, and **runtime/deployment evidence not checked**. Keep product intent distinct from repository and production facts.
4. Walk the end-to-end journeys by actor and system boundary. Identify missing handoffs, role ownership, authorization scope, data changes, notifications, external effects, retries, and failure outcomes. Resolve clear inconsistencies from available evidence; ask the user only for material product choices that cannot be inferred safely.
5. Before designing APIs or implementing backend work, record the workflow decision and its state changes. Do not encode unresolved product policy silently in an endpoint or database schema.
6. Maintain one canonical architecture/workflow reference in the project. Update diagrams and explanatory text together whenever an approved decision or implemented contract changes. Preserve history and mark superseded decisions clearly.
7. Choose diagram views because they answer distinct questions; do not create a diagram merely to maximize diagram count. Mermaid may approximate UML concepts. Label flowcharts accurately instead of claiming strict UML notation where the syntax is not UML.
8. Explain each diagram in plain language, including actors, boundaries, relationship/cardinality, trust assumptions, and what is current versus proposed. Include route/API and authorization tables where they clarify implementation responsibilities.
9. Derive acceptance scenarios for material requirements, including success, denial, boundaries, lifecycle transitions, retries/idempotency, and external failure paths. Label them as unexecuted plans until implementation checks actually run.
10. Verify internal consistency: terminology, workflow steps, diagram edges, role/action matrices, API catalog, and known gaps must agree. Report checks actually performed; do not imply runtime/deployment validation from a static review.

## Reusable references

- For a copyable prompt and its operating modes, read [`docs/prompts/system-workflow-architecture-prompt.md`](../../../docs/prompts/system-workflow-architecture-prompt.md).
- For explanations of the UML and UML-aligned views used in this project, read [`docs/system-architecture-uml-guide.md`](../../../docs/system-architecture-uml-guide.md).
- In UniFlow, the canonical current architecture reference is [`docs/system-architecture.md`](../../../docs/system-architecture.md); the role-by-role audit is [`docs/workflow-review.md`](../../../docs/workflow-review.md).

These paths are relative to this skill file. When copying the skill to another project, update the project-specific links to that project's canonical files; do not copy UniFlow product decisions as generic rules.
