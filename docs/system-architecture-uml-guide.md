# System architecture and UML guide

## What this package is for

The [system architecture reference](system-architecture.md) is UniFlow's working contract for how the product is intended to operate across roles, web/mobile clients, APIs, database and storage, notifications, and outside services. Its goal is to make the whole system understandable before backend work begins, then to let engineers trace each new route or data change back to an agreed workflow.

Use it to:

- explain the system to a new engineer or another coding agent;
- check that every actor has a coherent end-to-end path;
- make role ownership, scope, read/write permissions, and trust boundaries explicit;
- decide whether a need belongs in a client, Next.js route, Supabase/RLS policy, database function, or external integration;
- identify missing states, failure paths, retries, duplicate-write risks, and notification triggers before designing APIs;
- keep product decisions separate from current code and unknown production configuration;
- update diagrams and prose together when a product decision or implementation changes.

It is **not** proof that the target behavior has shipped, proof of the deployed database/RLS state, a substitute for implementation tests, or approval of a visual design. UniFlow's major target journeys, product framing, goals, and minimum account data are owner-approved and consolidated in the architecture and workflow review; implementation and production conformance remain unverified.

## One system, several complementary views

Read the architecture as a connected set of views. Each view answers a different question; no single diagram explains the full system.

```mermaid
flowchart LR
  Actors[People and roles] --> Goals[Workflows and decisions]
  Goals --> Surfaces[Web portals and mobile app]
  Surfaces --> Components[Client, API, auth, data, storage, events]
  Components --> Boundaries[Trust and authorization boundaries]
  Boundaries --> Domain[Entities and relationships]
  Domain --> Lifecycles[States, transitions, retries, outcomes]
  Goals --> Contracts[Routes, API catalog, role/action matrix]
  Contracts --> Components
```

In practical terms, start with **who needs to do what**, trace that through **which screen or system receives the action**, identify **which component owns it**, then define **what data changes and who is permitted to change it**. Finally, describe **what happens next**, including failure and retry behavior. The route catalog and authorization matrix connect the pictures to API/database work.

## What each view explains

The sections below refer to views in [system-architecture.md](system-architecture.md). Some diagrams use Mermaid flowchart syntax to express UML-aligned concepts. They are useful system models, but they are not all strict UML notation.

| View in the architecture | Question it answers | How to read it | UniFlow-specific use |
| --- | --- | --- | --- |
| Actor/role table and **UML use-case view** (§2) | Who interacts with UniFlow, through which surface, and toward which goals? | Person/role nodes connect to goals inside Web or Mobile boundaries; external-service nodes indicate supporting dependencies. | Distinguishes Uniflow Admin, University Admin, Dean, HOD, Level Advisor, Lecturer, Student, and representative capabilities. It summarizes goals; it is not a page map or authorization proof. The Mermaid `flowchart` is use-case-style, not strict UML use-case notation. |
| **Academic hierarchy** (§2) | Who supervises or creates which academic scope? | Arrows are labeled with the specific delegation or task. | University Admin assigns one active Dean per faculty; each assignment includes that same lecturer identity in the faculty pool with Dean title, and replacement ends the prior leadership assignment while retaining Lecturer identity and pool membership. Deans assign one active HOD per department, and each lecturer may be HOD for only one department; each assignment includes that same lecturer identity in the pool with HOD title, and replacement ends the prior leadership assignment while retaining Lecturer identity and pool membership. Dean offices create accounts for other lecturers. One lecturer may hold only one active special role among Dean, HOD, and Level Advisor. HODs create levels, assign one Level Advisor per level until replaced, own offerings/timetables, and publish course choices; advisors manage their assigned levels. |
| **Inherited visibility and edit boundaries** (§2) | What can each role read and write? | Solid arrows identify delegated writes; dashed arrows identify inherited read-only access. The table spells out scope and exceptions. | Prevents the mistaken inference that a senior role's ability to see a student or roster also lets them edit it. HOD and Level Advisor share lecturer-assignment edits only within their respective scopes. |
| **Deployment and trust-boundary view** (§3) | Which runtime systems communicate, and where does privileged access cross a boundary? | Nodes are clients/services; labeled arrows identify HTTPS, user JWT, RLS, or service-role connections. | Shows browser and Expo app, Next.js SSR/API, Supabase Auth/Postgres/Realtime/Storage, and email. The service-role connection must be protected by per-handler authentication and authorization because it bypasses RLS. |
| **Host/route map** (§4) | Where does a request enter and which portal or role surface owns it? | Host and route families map to public site, platform admin, university portal, or API handlers. | Separates `admin.uniflowapp.xyz` from university subdomains and public registration. It also calls out that API paths cannot rely on page/proxy guards. |
| **Mobile route/activity view** (§4) | What happens at app launch, session restore, role check, and navigation? | Start at launch, follow restore/authentication, take the branch for the account/appointment, then follow available screens/actions. | Shows Student, Class Rep/Assistant, Lecturer, and scoped lecturer identity routing. The diagram describes route capability, not data authorization; RLS/server checks still must enforce scope. |
| **Component/package view** (§5) | Which software responsibilities and integration points make up the system? | Client groups depend on backend capabilities; backend capabilities connect to persistence, auth, events, files, and mail. | Helps place a feature in client, direct Supabase, RPC, Next.js API, or an external provider. It explicitly does not claim all traffic passes through Next.js. |
| **Conceptual class/domain diagram** (§6) | What important entities exist and how are they related? | Class boxes represent entities/attributes; labeled connectors and multiplicities describe relationships. | Relates University, Faculty, Department, Course, CourseOffering, TimetableSlot, Enrollment, ClassUpdate, ClassStatusReport, Resource, Assignment, AssignmentSubmission, and Profile. The latest saved report determines current status while prior reports remain history. Report history and assignments are proposed target extensions, not current database schema; checked-in SQL is incomplete and does not prove deployed schema. |
| **Scoped role-assignment model** (§6) | How can extra authority attach to an existing lecturer/student identity? | Assignment classes associate a person with a bounded faculty, department, or level; representative appointments bind students to positions and levels. | Represents Dean/HOD/Level Advisor as lecturer identities with added scope, and Class Rep/Assistant as student appointments, instead of treating their capabilities as unrelated accounts. It is a proposed model, not current schema. |
| **Activity views** (§7) | What ordered steps, branches, and responsibilities make a workflow complete? | Follow arrows; diamonds/branches show decisions; labels show actor or outcome; loop edges show retry. | Covers delegated academic setup, registration, and class-status reporting. These workflow diagrams are Mermaid flowcharts used to express activity logic, rather than strict UML activity notation. |
| **Sequence views** (§7) | Which participant sends which message, in what order, and which side effects follow? | Read top to bottom; vertical participants are actors/services; horizontal arrows are requests/replies; `alt` blocks are conditional outcomes. | Shows OTP verification before registration insert, then admin notification and receipt email; approval/rejection and academic setup have separate sequences. Use it to check ordering, not to invent API names. |
| **API/authorization catalogs** (§8–9) | Which callers can perform which operation, and where is that permission enforced? | Each table row identifies route/data surface, caller, tenant/scope boundary, effects, and gaps. | Makes server-handler checks, Supabase RLS, storage policies, and direct client calls explicit; it distinguishes current checks from target permissions. |
| **Lifecycle/state diagrams** (§10) | Which states can a record enter, and what events move it between them? | Nodes are states; labeled arrows are event/guarded transitions; terminal nodes mark completion. | Registration states cover email verification, pending review, approval/rejection, and reapplication. Course materials move between student-visible, lecturer archive/review, and permanent removal states, with lecturer restoration and student restoration as separate actions. Class status values are attributes, not a review/verification lifecycle. |

## How to trace a feature through the whole model

For a concrete example, trace a student course selection as follows:

1. **Actor and goal:** Student wants to take a course offered to their level.
2. **Ownership and permission:** HOD owns department offerings and publishes course choices to a level; the student chooses among those choices.
3. **Route/surface:** the student uses the mobile app; an implementation must expose only offerings published to that student's level.
4. **Domain change:** the choice creates an enrollment for that student and course offering. A student is not automatically enrolled in every offering for the level.
5. **Time rule:** HOD chooses when selection opens. The window closes automatically at the start of exam week on the University Admin-published academic calendar; the cutoff follows later University Admin calendar date changes, even after selection opens; after the current cutoff, the selection is locked for that exam period.
6. **Authorization:** the server/RLS must validate the student's active level membership, offering-level match, enrollment state, and cutoff. Hiding a button is not authorization.
7. **Adjacent workflows:** assignment audience uses the enrolled students of that offering; timetable/course information should reflect the selected offerings. Notifications should be checked against the product notification rules.
8. **Evidence status:** this is confirmed target behavior, while delegated HOD/Level Advisor scopes and student selection-based enrollment are not implemented in current code.

After selection, an enrolled student may access materials and assignments for that specific offering. The HOD may assign multiple lecturers to an offering, and any lecturer assigned to it may manage its materials and assignments. In the conceptual class diagram, `CourseOfferingLecturerAssignment` represents the many-to-many lecturer/offering relationship; `Resource` and `Assignment` belong to the offering. Assignment audience is the students actively enrolled in that offering. Lecturers may save drafts visible only to assigned lecturers; drafts are hidden from students and cause no student notifications until published. Only the lecturer who created a draft may discard it. Any assigned lecturer may edit a published assignment's instructions or deadline; notify enrolled students in-app when either saved value changes. Before the first submission, the deadline may move earlier or later; after a submission exists, it may only be extended. Submission settings (response mode, accepted formats, file-count limit, and late-submission setting) may be edited before the first student submission; notify enrolled students if they change. Lock those settings after the first submission. An assigned lecturer may also withdraw a published assignment; it leaves the students' active assignment work, enrolled students are notified, new submissions and replacements stop, and existing submissions remain available to lecturers. Students retain read-only access to their own submissions. Any assigned lecturer may restore the assignment to student active work; enrolled students are notified. Restoration retains the current deadline; if it has passed, submissions stay closed until an assigned lecturer extends it and notifies students. The Lecturer chooses text or file response; for file response, the accepted formats are PDF and Word documents (`.pdf`, `.doc`, `.docx`), with the Lecturer selecting the subset accepted for each assignment. They also choose whether students may upload one or multiple files and set the maximum count when multiple files are allowed. UniFlow enforces a global maximum size per file; the current agent-selected default is a configurable 25 MiB cap, subject to storage/provider validation before implementation. Late submissions default off, and a student may replace a submission until the original deadline. Deadline entry, display, and evaluation use Nigerian Time (`Africa/Lagos`); stored timestamps should be normalized to UTC. If late submissions are enabled, first-time late work is accepted and marked late; it does not extend the replacement deadline for an already submitted response. A replacement becomes the current submission; lecturers see only the latest version, with the selected safe replacement persistence (upload first, switch current pointer after success, then asynchronously clean superseded objects) and no user-visible version history. Published assignments use withdraw/restore rather than lecturer permanent deletion. The selected material permanent-delete behavior removes access immediately and queues object deletion with retries; provider backup retention remains an operations constraint. The lecturer who created the assignment alone receives alerts when each 50 distinct students submit to that assignment; replacements do not increase the student count. Other assigned lecturers retain management access. No assignment implementation was found. The authorization view must enforce lecturer assignment for management and active student enrollment for access/submission. For materials, deletion for students preserves a lecturer recovery path; lecturers restore the material to their own review before separately restoring student access. Permanent deletion removes access for both roles immediately and queues object deletion with retries; provider backup retention remains an operations constraint.

This trace demonstrates why a flowchart alone is insufficient: the role hierarchy establishes ownership, activity/sequence views establish order, the domain model establishes data, and the authorization matrix establishes enforcement.

## UML terminology and evidence discipline

- **UML is a modeling language, not a requirement to draw every diagram type.** Select the views that explain actual system questions. A well-explained subset is more useful than a gallery of redundant diagrams.
- **Mermaid syntax is not synonymous with UML.** In UniFlow, `flowchart` is being used for activity-like and use-case-style views; `classDiagram`, `sequenceDiagram`, and `stateDiagram-v2` use more directly UML-like structures. Describe the chosen notation honestly.
- **A conceptual class diagram is not a database migration.** Do not turn inferred attributes or cardinalities into schema claims without checking project SQL and deployed state.
- **A target workflow is not an implementation.** Mark intended behavior separately from code support. Mark production or external delivery as not verified unless it was actually checked.
- **A flow must include failure paths when failure changes the product outcome.** In UniFlow, invalid/expired OTP must block creation; receipt-email failure occurs after a saved registration and must not undo it; retries must not duplicate application records.
- **Arrows need semantics.** Say whether a connector means invocation, data flow, ownership, supervision, inheritance, notification, or read/write permission. Label it; do not rely on geometric direction alone.
- **One canonical home.** Keep the substantive diagrams in `docs/system-architecture.md`. Use this guide for reading instructions and `docs/workflow-review.md` for the role-by-role evidence audit, not as competing architecture definitions.

## How to maintain the reference

When a new workflow decision arrives:

1. Record it as a confirmed rule, including actor, scope, timing, data effect, notification, and failure behavior as relevant.
2. Identify all affected views: activity/sequence, class/domain, state, role/action matrix, API catalog, route map, and explanatory prose.
3. Update the canonical architecture and workflow audit in the same documentation change. Preserve current-code evidence alongside the target rule.
4. Search for contradictory old wording, especially in legacy workflow docs and current-code diagrams. Label historical implementation paths as current evidence rather than target behavior.
5. Validate diagram fences and cross-references. A text/diagram consistency check is documentation validation, not a runtime or database test.
6. Keep a clear status: decisions recorded, unresolved questions, implementation gaps, and production checks not performed.

For a new project, use the [reusable system workflow and UML architecture prompt](prompts/system-workflow-architecture-prompt.md), then adapt role names, services, state models, security boundaries, and evidence rules to that project instead of copying UniFlow's product decisions.
