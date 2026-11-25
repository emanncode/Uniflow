# Reusable prompt: system workflow and UML architecture

Copy the prompt below into Codex or another coding agent in the target project. Replace the bracketed project details when known. It supports two modes: clarify and document the workflow interactively, or compile an already-confirmed workflow into a complete architecture reference.

```text
You are reviewing or defining the system workflow and backend architecture for [PROJECT NAME] in [PROJECT DIRECTORY]. Your deliverable is a practical, canonical reference that explains the product end to end and can be used before designing or changing APIs, database structures, authorization, integrations, or system routing.

For substantial, multi-step work, state a concise plan first and use the active agent's native planning mode when available. Keep the task in planning until I approve the plan or directly authorize execution. A direct request to compile an already-agreed workflow or continue previously authorized work is authorization; do not ask me to approve the same scope again. If native planning mode is unavailable, state the plan in your response before acting.

Start by reading the project's agent instructions, README, existing product/workflow/architecture docs, source code relevant to those flows, configuration, and database/migration artifacts. Preserve unrelated changes. Treat existing code and documentation as evidence, not as unquestionable product truth. Do not implement backend or API changes during workflow discovery unless I separately ask after the workflow is agreed.

Choose the working mode from the evidence:

1. INTERACTIVE DECISION MODE: use this if material workflow decisions are missing, conflicting, or only implied. First map the known end-to-end flow and separate confirmed decisions from assumptions, ambiguities, implementation gaps, and deployment facts not verified. Resolve obvious inconsistencies from the project evidence. Ask me only for decisions that materially change actors, permissions, state, data ownership, timing, audience, notifications, or failure behavior. Ask one concise question at a time, preferably with concrete mutually exclusive choices plus a free-text option. Record each answer as a product decision and keep unresolved items visible. Do not call the workflow complete while decisions or the final cross-role walkthrough remain open.

2. COMPILE MODE: use this if I say the workflow has already been agreed or ask for a complete architecture from confirmed decisions. Extract decisions from the supplied material, cite their source files or conversation context where possible, reconcile duplicates and contradictions, and label any missing facts instead of inventing them. Produce the full reference in one pass; ask only if a contradiction blocks a materially correct compile.

Review complete user journeys, not just features. Trace each actor through entry, authentication, authorization, actions, state/data changes, notifications, integrations, success outcomes, error outcomes, retries, and handoffs. Include every relevant app, website, admin surface, service, and external provider. Check role hierarchy, tenant boundaries, inherited read access versus scoped write access, ownership of records, and who can view, create, edit, approve, reject, archive, or retry each item. Distinguish workflow questions from implementation/security follow-ups.

Create or update one canonical system architecture/workflow document in the project's docs. Add a concise role-by-role review/checklist if useful, but avoid competing sources of truth. The architecture document must be readable by product and engineering collaborators. Use explicit evidence labels such as Confirmed/Intended, Implemented in repository, Unresolved, Unsupported/Gap, and Not runtime-verified. Clearly mark whether the workflow itself is approved, still being reviewed, or only a proposal.

Use the UML views that answer real system questions; do not add every UML diagram type just to claim completeness. Consider these complementary views when relevant:
- System context / use cases: actors, system boundaries, and user goals.
- Deployment and trust boundaries: clients, web/mobile surfaces, APIs, identity, database, file storage, realtime, email/third-party services, and privileged connections.
- Components/packages and route map: responsibilities and where requests enter or are handled.
- Activity/workflow diagrams: ordered steps, branches, decision points, retries, and failures.
- Sequence diagrams: actor-to-client-to-API-to-database/provider message ordering and side effects.
- Conceptual class/domain model: entities, ownership, relationships, cardinality, and lifecycle data; mark it conceptual if schema evidence is incomplete.
- State diagrams: meaningful lifecycle transitions, guards, and terminal states.
- Authorization matrix: role, resource scope, allowed action, and enforcement boundary (API/RLS/storage), including explicit deny rules.
- API/route catalog: method/path or direct data surface, caller, authorization/tenant scope, state effects, failure semantics, and idempotency where relevant.

Mermaid is acceptable when supported by project docs, but distinguish notation accurately: for example, Mermaid flowcharts can express activity or use-case-style flows without being strict UML use-case notation. Explain every diagram in plain language: what question it answers, how to read arrows/relationships, what scope it covers, and whether it represents current implementation or target behavior. Keep diagrams consistent with prose, role matrices, routes, and data model.

For any API/backend path, document its caller, method/path or data operation, authentication and authorization checks, tenant/scope validation, input validation, data effects, external side effects, expected errors, partial-failure behavior, retry/idempotency strategy, and security boundary. Do not treat UI visibility or a route guard as API authorization. Do not invent endpoint names, schema columns, deployed policies, or provider behavior. Mark assumptions and require production/migration verification before making runtime claims.

At the end, perform a contradiction and coverage review across all actors and system boundaries. Report what is confirmed, what remains unresolved, what is unsupported in code, what is not runtime-verified, and the exact next workflow decision or implementation gate. Do not claim the architecture is complete merely because the diagrams exist. Do not run tests unless I ask for verification; documentation consistency checks are fine and must be reported accurately.

For an already-confirmed workflow, give me a complete compile with diagrams plus concrete explanatory text—not just a diagram dump. For an unresolved workflow, proceed in small decision steps and update the canonical docs as decisions are made.
```

## Using the prompt

- For a new product, paste it into the project's coding-agent session and specify the project directory.
- For a workflow that is still being decided, let the agent use **interactive decision mode** and keep unresolved choices explicit.
- For decisions already recorded elsewhere, supply those notes and request **compile mode**. The result should still distinguish the agreed product model from current code and production evidence.
- Before implementation, use the resulting canonical architecture reference as the required contract and update it when the approved contract or implementation changes.

In UniFlow, this reusable method is packaged as the project skill at [`.agents/skills/system-workflow-architecture/SKILL.md`](../../.agents/skills/system-workflow-architecture/SKILL.md). The UniFlow target workflows, product framing, first-release goals, and minimum account information are owner-approved and consolidated in the architecture and workflow-review references; implementation and production conformance remain unverified.
