# UniFlow Design and Brand System Plan

**Status:** Active process plan · no visual direction or UI layout is approved yet

**Scope:** Mobile app first, followed by the University Admin and Uniflow Admin web portals

**Source of truth:** This plan records sequence, review gates, and fallback rules. Product facts must be reconciled against current code before they are used in a design.

## Why the process is changing

We moved into polished visual concepts before confirming the wireframe structure, and improvised an iPhone shell and operating-system chrome. That produced a misleading device presentation and premature screen designs. The concepts currently in `design/foundation.pen` are rejected rough explorations. Preserve them as history, but do not reuse them as visual or structural references.

## Working terms

- **Workflow map:** verified steps, decisions, outcomes, and exceptions for a role's task.
- **Wireframe:** a low-detail layout that tests content order, navigation, actions, and states. It uses grayscale and simple blocks; it does not decide colors, typeface, illustration, or brand styling.
- **Visual direction:** a selected way to express the brand through type, color, composition, shape, imagery, and icon treatment.
- **Design system:** approved foundations, semantic tokens, reusable components, states, usage guidance, and platform-specific rules.
- **Prototype/mockup:** a presentation or interaction model. A device frame around a design does not make its OS chrome native or validate runtime behavior.

## Sequence and review gates

### 0. Freeze and label current work

- Keep the existing rejected frames intact for traceability; do not edit or extend them.
- Label all new work by phase and status: `Draft`, `For review`, or `Approved`.
- Do not implement UI or promote draft colors/type/components into shared tokens.

**Gate 0:** Workspace and current decisions are recorded. No approval of visual work is implied.

### 1. Reconcile product workflows

Inspect the current app and web routes, data actions, project documentation, and relevant states. Produce a compact flow map for:

1. Student: sign in, Today, timetable, class-change awareness/confirmation, courses, and resources.
2. Lecturer/dean/HOD: sign in, teaching schedule, class-status update, courses, and resources.
3. University Admin: sign in, university setup, academic structure, staff/students, courses/offerings, timetable, and resources.
4. Uniflow Admin: sign in, registration review, approval/rejection, university management, and notifications/settings where verified.

For each flow, record the trigger, user choice, system response, success result, loading/empty/error states, and recovery route. Mark every statement `Verified`, `Document-only`, `Unclear`, or `Not implemented`. Resolve mismatches against code; do not design from documentation claims alone.

**Gate 1 — workflow review:** User confirms the workflow summary and the first task to wireframe. If evidence conflicts or an action is not implemented, pause that path and record the mismatch rather than inventing behavior.

### 2. Wireframe mobile structure

Start with low-fidelity grayscale layouts for the confirmed representative student and lecturer tasks. The first candidate is the student Today screen and its class-change state; validate the lecturer Today/status-update flow alongside it. Then cover timetable, courses, and resources according to priority.

Wireframes define:

- Navigation and screen hierarchy.
- Content order and labels drawn from verified behavior.
- Primary/secondary actions and their consequences.
- Key loading, empty, error, offline, and success states.
- Safe-area/content boundaries and what scrolls.

Use real text labels and simple placeholders. Avoid decorative styling, brand colors, polished cards, and production-looking mock data. Label any illustrative data. Explore alternate structures as wireframes, not polished screens.

**Apple presentation rule:** Keep app content at the confirmed logical viewport and safe areas. Use an authentic Apple device frame/system asset when available. Do not draw or imitate the Dynamic Island, status icons, battery, system status bar, or native iOS tab bar by hand. If a genuine asset cannot be loaded in the design tool, show the wireframe as a clearly labeled logical viewport with safe-area guides; do not call it an iPhone mockup. Validate actual native chrome later in an iOS Simulator or on a device when available. Record when that runtime check cannot be performed.

**Gate 2 — structure review:** User approves the screen hierarchy, content, navigation, and behavior before any visual skin is applied. Rejected layouts are not reused without explicit selection.

### 3. Explore brand and visual direction on approved wireframes

Only after Gate 2, apply three materially different, purpose-led visual directions to the same approved screen/task and content. Compare type roles, color roles, hierarchy, shape, icon weight, motion principles, and use of imagery. Keep semantic status colors distinct from brand identity. Use the approved device frame and identical viewport for each comparison.

Show how each direction could extend to one lecturer screen and one desktop web-admin surface before selection. Use desktop/browser framing for web, not a phone shell. Keep claims about institutional fit or user preference labeled as hypotheses until researched.

**Gate 3 — direction selection:** User chooses a direction or asks for revisions. No option becomes the brand by default. Record the decision and rationale.

### 4. Build and verify the design system

For the selected direction, define and document:

- Brand positioning, voice, identity use, and cross-surface principles.
- Color primitives and semantic roles, light/dark behavior if in scope, and contrast pairs.
- Typography roles and platform fallbacks, spacing, sizing, shape, borders, elevation, and motion.
- Lucide icon sizing and bold-weight rules; use labels for ambiguous or consequential actions.
- Mobile and web components, variants, interaction states, content guidance, and exceptions.
- Accessibility, safe-area, text-scaling, responsive, and density rules.

Verify actual pairwise contrast (WCAG 2.2 AA targets where applicable), clipping, long text, reduced motion, non-color status communication, touch targets, and both light/dark only if both are approved requirements. Canvas checks are design review, not runtime or usability testing.

**Gate 4 — system approval:** User reviews a cohesive system and representative student, lecturer, University Admin, and Uniflow Admin applications. Record unresolved items explicitly.

### 5. Apply to product code

Implement only the screens/components the user approves. Preserve routes, data contracts, role access, and existing functional behavior. Validate rendered app/web output at supported sizes. Test native iOS behavior in an actual simulator/device when available; do not infer it from a Pencil canvas or browser preview.

**Gate 5 — implementation review:** Report exact files changed, checks actually run, runtime coverage, and remaining limitations. Do not claim implementation is complete until the approved scope has been rendered and checked.

## Consistency and contingency rules

- Keep this plan, the verified workflow map, and a short decision log as the project record; chat is not the sole source of truth.
- After each gate, update the record with date, decision, owner, and remaining questions. Do not silently move a decision from draft to approved.
- If a user rejects a deliverable, record the reason, stop using it as a precedent, revise the current phase, and do not advance to the next gate.
- If documentation and code disagree, return to workflow reconciliation and show the conflict before designing that behavior.
- If the design tool lacks authentic Apple resources, preserve the logical viewport and safe-area guides and clearly label the limitation. Never substitute hand-drawn system chrome.
- If iOS Simulator/device access is unavailable, finish design review but leave native runtime validation explicitly pending.
- If a feature is missing or its behavior cannot be established, mark it unresolved and exclude it from the wireframe until verified; do not invent a product flow to fill the space.
- Keep existing unrelated work and user changes untouched. Do not delete prior files or concepts unless explicitly asked.

## Immediate next deliverable

Complete Gate 1: reconcile the four role workflows and their important states against current code. Then present the concise workflow map for review. Do not create or polish another screen until that review is complete.
