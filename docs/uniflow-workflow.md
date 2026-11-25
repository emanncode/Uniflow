# Uniflow Platform Workflow

> **Superseded as the canonical backend/workflow reference.** This file is retained as historical product documentation and may contain stale route or behavior claims. Use [system-architecture.md](system-architecture.md) for current repository-backed workflows, UML views, API inventory, backend boundaries, and unresolved gaps. Update that canonical document when backend or system behavior changes.

End-to-end guide to how **Uniflow Admin**, **University Admin**, and the **mobile app** connect — from a university registering on the marketing site to a student or lecturer using the app on campus.

---

## Table of contents

1. [Platform overview](#1-platform-overview)
2. [Domains, hosts, and routing](#2-domains-hosts-and-routing)
3. [Roles and access matrix](#3-roles-and-access-matrix)
4. [Phase 1 — Public registration](#4-phase-1--public-registration)
5. [Phase 2 — Uniflow Admin (super admin)](#5-phase-2--uniflow-admin-super-admin)
6. [Phase 3 — University onboarding](#6-phase-3--university-onboarding)
7. [Phase 4 — University Admin portal](#7-phase-4--university-admin-portal)
8. [Phase 5 — Creating staff and students](#8-phase-5--creating-staff-and-students)
9. [Phase 6 — Mobile app](#9-phase-6--mobile-app)
10. [Password and security policies](#10-password-and-security-policies)
11. [Notifications and real-time](#11-notifications-and-real-time)
12. [Quick reference](#12-quick-reference)

---

## 1. Platform overview

Uniflow is a monorepo with two applications sharing one Supabase backend:

| App           | Stack               | Who uses it                                  |
| ------------- | ------------------- | -------------------------------------------- |
| `uniflow-web` | Next.js 16          | Uniflow operators, university administrators |
| `uniflow-app` | Expo / React Native | Students, lecturers, deans, HODs             |

```mermaid
flowchart TB
  subgraph public [Public / Apex]
    Marketing["Marketing site /"]
    Register["/register"]
    LoginApex["/login — Uniflow Admin"]
  end

  subgraph super [admin.uniflowapp.xyz]
    Dashboard["/(dashboard)"]
    Registrations["Registrations review"]
    Universities["Universities list"]
  end

  subgraph uni ["{short}-admin.uniflowapp.xyz"]
    UniLogin["/login"]
    UniOverview["Overview / Faculties / Staff"]
    UniSettings["Settings"]
  end

  subgraph mobile [Mobile App]
    AppLogin["Login"]
    StudentTabs["(student) tabs"]
    LecturerTabs["(lecturer) tabs"]
  end

  Register -->|"pending application"| Registrations
  Registrations -->|"approve"| UniLogin
  UniOverview -->|"create staff/student"| AppLogin
  AppLogin --> StudentTabs
  AppLogin --> LecturerTabs

  LoginApex --> Dashboard
  Dashboard --> Registrations
  Dashboard --> Universities
  Universities -->|"reset password email"| UniLogin
```

**High-level journey**

1. A university **registers** on the public site.
2. A **Uniflow Admin** reviews and **approves** the application.
3. The university gets a **dedicated admin portal** (`{shortname}-admin.uniflowapp.xyz`).
4. **Current code:** the University Admin sets up faculties, departments, courses, timetables, and creates staff/student accounts. **Target:** University Admin assigns one active Dean per faculty. A Dean maintains faculty HOD officers, creates departments, and assigns one active HOD per department, with each lecturer limited to one HOD department; replacement ends the prior leadership assignment, while the outgoing person remains a Lecturer in the faculty pool. Both Dean and HOD assignments use the same lecturer account in the pool with the scoped title; no duplicate account is created. A lecturer may hold only one special title among Dean, HOD, and Level Advisor at a time. Dean creates accounts for other lecturers in the faculty pool. Lecturers may teach across departments. HOD creates levels, selects a Level Advisor from the faculty lecturer pool, owns department course offerings/timetables, and manages department-wide teaching assignments. The Level Advisor has assigned-level teaching-assignment access, creates student accounts from the details entered, adds students to that level, and appoints its Class Rep and Assistant Class Rep. Students select offerings published for their level and may add/drop during the window HOD opens; it closes at the start of exam week on the university-wide calendar set by University Admin, and the cutoff moves if that date changes. Exact officer/lecturer/student information fields are deferred.
5. Staff and students receive a **set-password email**, install the app, and sign in.
6. The app routes them into **student** or **lecturer** experiences based on role (dean and HOD use the lecturer experience).

---

## 2. Domains, hosts, and routing

### Production hosts

| Host                               | Purpose                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `uniflowapp.xyz`                   | Marketing, public registration, Uniflow Admin login, password reset landing |
| `admin.uniflowapp.xyz`             | Uniflow Admin dashboard (role-gated)                                        |
| `{shortname}-admin.uniflowapp.xyz` | Per-university admin portal (e.g. `abu-admin.uniflowapp.xyz`)               |

### Local development

| Host                               | Maps to                        |
| ---------------------------------- | ------------------------------ |
| `localhost:3000`                   | Apex (same as production apex) |
| `admin.localhost:3000`             | Super admin subdomain          |
| `{shortname}-admin.localhost:3000` | University portal              |

Auth cookies are shared across `*.localhost` in dev via `domain: ".localhost"`.

### How university URLs work internally

Users on a university subdomain see **clean paths** without `/u`:

```
abu-admin.uniflowapp.xyz/faculties   →  internally /u/faculties
abu-admin.uniflowapp.xyz/login       →  internally /u/login
```

The Next.js **proxy** (`uniflow-web/src/proxy.ts`) handles:

- Rewriting external paths to internal `/u/*` routes
- Redirecting `/u/*` back to canonical external URLs
- Auth guards per host (super admin vs university portal vs apex)
- Blocking self-service `/forgot-password` (redirects to `/login`)

---

## 3. Roles and access matrix

| Role / capability | Current code | Target access | Target assigned/created by |
| --- | --- | --- | --- |
| `uniflow_admin` | Platform web only | Platform web only | Manual / seed |
| `university_admin` | University web only | University web; creates faculties and assigns Dean | University approval flow |
| Lecturer | Mobile lecturer app; current creation by University Admin | Mobile lecturer app; included in the faculty-wide pool when created/assigned by University Admin if this person is the Dean; other lecturer accounts are created by Dean's office; may teach across departments | Dean |
| Dean title | Existing `dean` profile role routes to mobile; no scoped web admin | Lecturer mobile + faculty-scoped web; maintains HOD officer list, creates departments, and assigns HODs | University Admin maintains Dean officer list and assigns Dean to faculty |
| HOD title | Existing `hod` profile role routes to mobile; no scoped web admin | Lecturer mobile + department-scoped web; creates levels, selects Level Advisors from faculty lecturer pool, and owns offerings/timetables | Dean maintains HOD officer list and assigns HOD to department |
| Level Advisor title | Not modeled | Lecturer mobile + assigned-level web; creates student accounts, adds students, and appoints reps | HOD selects a lecturer for each department level |
| Student | Mobile student app; current creation by University Admin | Mobile student account created when Level Advisor adds student to a department level | Level Advisor |
| Class Rep / Assistant appointment | Not modeled | Student mobile capability; equal status-report permissions | Level Advisor appoints students in that level |

**Key rules**

- **Target hierarchy:** University Admin maintains Dean officers and assigns one active Dean per faculty, ending the previous faculty assignment on replacement; Dean maintains faculty HOD officers, creates departments, and assigns one active HOD per department, with each lecturer limited to one HOD department (automatically including that lecturer identity in the faculty pool with HOD title and ending a replaced leadership assignment while retaining lecturer identity and pool membership), and creates accounts for other lecturers in the pool; HOD creates levels, selects a Level Advisor from that pool for each level, and owns department offerings/timetables; Level Advisor creates student accounts when adding students to the assigned level and appoints its Class Rep and Assistant Class Rep. A lecturer may teach across departments.
- **Role identity:** Dean, HOD, and Level Advisor are lecturers with additional scoped titles/assignments. A lecturer may hold only one of these special roles at a time. They retain the mobile lecturer experience; web administration scopes add permissions rather than replacing the lecturer identity.
- **Inherited read access:** each administrator can view academic information throughout their descendant scopes, but inherited access is read-only. Dean can view departments and their lecturers, students, Level Advisors, and Class Reps; HOD can view student and rep lists without editing them. HOD and the Level Advisor share editable lecturer teaching assignments within the department/assigned-level boundary. HOD owns department course offerings and timetables, and publishes course choices to levels. University Admin can view all university-wide academic information; write access remains limited to its direct setup responsibilities.
- **Representative appointments:** each level has one Class Rep and one Assistant Class Rep, appointed by its Level Advisor. Appointments continue until replaced rather than expiring at the end of an academic session; a student may hold a representative role for one department level only.
- **Current implementation differs:** only University Admin has web authorization; Dean/HOD already route into mobile lecturer UI, but have no scoped web access. Faculty lecturer-pool management, Level Advisor, level creation/assignment, and advisor student/representative management are not implemented.
- Inactive accounts (`is_active: false`) cannot sign into the app.

---

## 4. Phase 1 — Public registration

**Where:** `https://uniflowapp.xyz/register`

**Target workflow (product-confirmed; not implemented in current code)**

1. A university representative enters their email and requests a one-time code.
2. They can continue filling the registration form while the code arrives.
3. Before final submission, they enter the code; the server validates that it is valid, unused, unexpired, and bound to the exact email on the application.
4. Invalid or expired codes block submission while preserving the completed form. A valid code is consumed once, then a pending row is inserted into `university_registrations`.
5. Uniflow Admin is alerted after the pending registration is successfully created.
6. After the record is saved, send a separate application-received email. If the email fails, keep the application submitted, show the failure, and offer an email-only retry; do not create a duplicate application or require another OTP.

**Current implementation differs:** it inserts the pending row first and then calls `/api/send-registration-email`; it has no pre-submit email-code verification.

**Typical fields**

- University name and short name (lowercase, used for subdomain)
- Official email, phone, country, state
- Contact person name and role
- Estimated student count, website

**Outcome:** The application waits in the queue for Uniflow Admin review. No portal or accounts exist yet.

```mermaid
sequenceDiagram
  participant Rep as University rep
  participant Web as uniflowapp.xyz
  participant DB as Supabase
  participant Email as Resend

  Rep->>Web: Request email verification code
  Web->>Email: Send one-time code
  Note over Rep,Web: Applicant continues completing form while code arrives
  Rep->>Web: Submit form with code
  Web->>Web: Validate code for exact email; consume once
  alt Invalid or expired code
    Web-->>Rep: Preserve form and allow retry/resend
  else Valid code
    Web->>DB: Insert university_registrations (pending)
    DB-->>Web: Saved; notify Uniflow Admin
    Web->>Email: Send separate application-received email
    alt Receipt email fails
      Web-->>Rep: Submitted; receipt failed; offer email-only retry
    else Receipt email succeeds
      Web-->>Rep: Application submitted; receipt sent
    end
  end
```

---

## 5. Phase 2 — Uniflow Admin (super admin)

### Signing in

**Login URLs**

- `https://uniflowapp.xyz/login`
- `https://admin.uniflowapp.xyz` (redirects unauthenticated users to `/login`)

**Login steps**

1. Email + password via Supabase `signInWithPassword`.
2. Portal verification: `POST /api/auth/verify-portal` with `portal: "uniflow_admin"`.
3. If the profile role is not `uniflow_admin` → sign out, show access denied.
4. Redirect to `/(dashboard)`.

> OTP verification exists in code but is **currently disabled** on both admin login flows.

### Dashboard areas

| Route                        | Purpose                                                       |
| ---------------------------- | ------------------------------------------------------------- |
| `/(dashboard)`               | Overview — registration stats, recent applications            |
| `/(dashboard)/registrations` | Approve or reject pending university applications             |
| `/(dashboard)/universities`  | List approved universities; send password reset to uni admins |
| `/(dashboard)/notifications` | Platform notifications                                        |
| `/(dashboard)/settings`      | Edit profile; change password (requires current password)     |

### What Uniflow Admin does NOT do

- Manage individual students or lecturers (that is University Admin work).
- Use the mobile app (role is web-only).
- Use self-service “Forgot password?” (must contact another Uniflow administrator).

```mermaid
flowchart LR
  A[Login uniflow_admin] --> B[Dashboard]
  B --> C[Review registrations]
  B --> D[Manage universities]
  C --> E[Approve / Reject]
  D --> F[Reset uni admin password]
```

---

## 6. Phase 3 — University onboarding

When a Uniflow Admin **approves** a registration (`POST /api/approve-university`):

### Backend steps

1. Normalize the official email address.
2. Create a Supabase auth user (email confirmed, bootstrap password server-side only).
3. Insert a `universities` row (`status: 'approved'`, `is_active: true`).
4. Insert a `profiles` row with `role: 'university_admin'` linked to that university.
5. Mark the registration `status: 'approved'`.
6. Generate a **recovery (set-password) link** targeting:
   ```
   https://uniflowapp.xyz/reset-password?university={shortname}
   ```
7. Send the **approval email** with:
   - Portal URL: `{shortname}-admin.uniflowapp.xyz`
   - Login email
   - “Set Password & Get Started” button

### University Admin first login

1. Open the set-password link from the approval email.
2. Tap **Continue to reset password** (establishes a recovery session).
3. Choose a new password.
4. Go to `{shortname}-admin.uniflowapp.xyz/login`.
5. Sign in with official email + new password.

The reset page detects the `?university=` parameter, shows the university name, and can redirect to the university subdomain when possible.

```mermaid
sequenceDiagram
  participant UA as Uniflow Admin
  participant API as /api/approve-university
  participant DB as Supabase
  participant Email as Resend
  participant Uni as University Admin

  UA->>API: Approve registrationId
  API->>DB: Create auth user
  API->>DB: Create universities + profiles (university_admin)
  API->>DB: generateLink (recovery)
  API->>Email: Approval + set-password link
  Email-->>Uni: Set Password & Get Started
  Uni->>Uni: /reset-password → set password
  Uni->>Uni: {short}-admin.../login → dashboard
```

### Rejection path

`POST /api/reject-university` marks the registration rejected, stores a reason, and sends a rejection email with a link to reapply at `/register`.

---

## 7. Phase 4 — University Admin portal

### Signing in

**URL:** `https://{shortname}-admin.uniflowapp.xyz/login`

**Login steps**

1. Page detects university from subdomain and shows university name.
2. `signInWithPassword`.
3. `verifyPortalAccess(token, "university_admin")`.
4. Proxy verifies `profile.universities.short_name` matches the subdomain (wrong portal → `/unauthorized?reason=wrong-portal`).
5. Redirect to overview (`/` on subdomain, `/u` internally).

**Password help on login:** “Contact your Uniflow administrator” — no self-service forgot password.

### Portal structure

**Sidebar navigation**

| Item          | Path (external)  | Purpose                               |
| ------------- | ---------------- | ------------------------------------- |
| Overview      | `/`              | Stats, quick actions, recent activity |
| Faculties     | `/faculties`     | Manage faculties                      |
| Notifications | `/notifications` | Portal notifications                  |
| Settings      | `/settings`      | Profile + password change             |

**Additional pages** (reachable from overview / faculties / departments)

| Page        | Purpose                                                              |
| ----------- | -------------------------------------------------------------------- |
| Departments | CRUD departments within a faculty                                    |
| Lecturers   | Create/manage lecturers, deans, HODs; CSV import; reset passwords    |
| Students    | Create/manage students (levels 100–500); CSV import; reset passwords |
| Courses     | Course catalog per department/level                                  |
| Timetable   | Schedule slots                                                       |

### Typical setup order (current implementation)

```mermaid
flowchart TD
  A[University Admin signs in] --> B[Create faculties and departments]
  B --> C[Create lecturers, students and leadership profiles]
  C --> D[Assign department, faculty and level]
  D --> E[Import combined course and timetable CSV]
  E --> F[Review preview and fix errors]
  F --> G[Commit courses, offerings, and scheduled slots]
  G --> H[Auto-enroll matching active students]
  H --> I[Users set password and sign in to mobile app]
```

This chart documents the current flat University Admin workflow. The target delegated chain is described above and in `docs/system-architecture.md`; do not treat this current flow as the approved target authorization model.

### Target setup and supervision order

```mermaid
flowchart TD
  UA[University Admin creates faculty and assigns one active Dean from officer list] --> D[Dean creates department and assigns one active HOD from faculty officer list]
  UA --> P[Same Dean lecturer identity enters faculty lecturer pool]
  P --> O[Dean office adds other faculty lecturer accounts]
  D --> H[HOD owns department setup]
  H --> L[HOD creates department levels]
  L --> A[HOD selects one Level Advisor per level from lecturer pool]
  H --> X[HOD has department-wide assignment access]
  A --> Y[Advisor has assigned-level access]
  X --> T
  Y --> T
  A --> S[Level Advisor creates student account and adds student to assigned level]
  S --> R[Level Advisor appoints Class Rep and Assistant Class Rep]
  T --> C[Lecturers teach assigned courses and report class status]
  C --> S
```

Dean, HOD, and Level Advisor are lecturer identities with additional scoped titles and permissions; a lecturer may hold only one special role at a time. When University Admin assigns a Dean, that same lecturer identity is automatically included in the faculty-wide pool and tagged Dean; when a Dean assigns an HOD, that same lecturer identity is included in the pool and tagged HOD; each lecturer may be HOD for only one department; the Dean's office creates accounts for other lecturers only, never a duplicate account for the Dean. HOD selects Level Advisors from that pool, owns department offerings and timetables, and has department-wide access to teaching assignments; the Level Advisor has access to assignments within the assigned level and creates student accounts when adding students. Students select courses offered to their level in the app, and selected offerings define their enrollment. HOD chooses when course selection opens; students may add/drop until the window closes at the start of exam week on the University Admin-published university-wide academic calendar. This target flow is not implemented by the current flat University Admin authorization model. Required officer, lecturer, and student profile fields remain for a later product discussion.

#### Academic setup: combined import and remaining manual paths

The preferred path on the **Timetable** page is **Combined import**. Create the
department's lecturers and students first, then upload one CSV with course,
lecturer, and optional schedule fields. The API defaults to the current
academic context (`getAcademicContext()`), while the request can override the
session and semester.

1. **Preview** validates course fields, schedule shape, and lecturer lookup.
   Fix errors before committing. An unmatched or blank lecturer is a warning,
   not an error, so the preview can still permit commit.
2. **Commit** creates or updates the catalog course. If the lecturer resolves
   to an active lecturer/dean/HOD in the selected university and department, it
   also creates/reactivates a `course_offerings` row and syncs the legacy
   `lecturer_courses` mapping. A complete schedule on that row creates or
   reactivates a `timetable` slot. Repeated course/lecturer rows can add
   multiple slots to the same offering.
3. If the lecturer is missing or unmatched, commit creates/updates the catalog
   course but skips the offering and timetable slot for that row. Assigning a
   lecturer later requires a later import or one of the manual assignment
   flows; auto-enrollment cannot enroll students into an offering that was not
   created.
4. When `auto_enroll` is enabled (the default for this API), commit runs
   auto-enrollment for **all active offerings** in the selected university,
   department, academic session, and semester. Active students are matched by
   department and level to the offering course's level and semester. Existing
   inactive enrollment rows are reactivated; existing active rows are kept.
5. Auto-enrollment is the intended explicit enrollment record, but some
   installed RLS helper functions also allow level-matched course/timetable
   reads when the student has no active enrollment records. Actual visibility
   therefore depends on which RLS migration version is installed, as well as
   the client's legacy query fallbacks.

The combined import is the preferred workflow, but not the only code path. The
Courses page still has catalog and lecturer-assignment UI, and the Timetable
page still supports adding slots manually. These paths remain relevant during
the migration. Mobile reads can fall back across `course_offerings`,
`lecturer_courses`, and timetable rows; some student and timetable queries also
relax semester filtering when the current academic context returns no rows.
These fallbacks aid compatibility but can surface data from another semester,
so they are not equivalent to strict session/semester isolation.

**Database prerequisite:** the `course_offerings` and related RLS migrations
must be applied to the target Supabase database before relying on these writes
and reads. Repository inspection confirms the SQL files exist, but does not
confirm which migrations have run in any deployed environment.

### University Admin capabilities

- Full CRUD on organizational structure (faculties → departments → courses).
- Current code creates staff profiles with roles `lecturer`, `dean`, `hod`; target treats Dean/HOD as lecturers with separate scoped assignments and adds Level Advisor.
- Current code creates students with academic level (100–500); target HOD creates department levels and the assigned Level Advisor creates student accounts and adds them to a level. Required profile fields are deferred for later product discussion.
- Deactivate or delete staff/students.
- **Reset passwords** for staff/students via `/api/reset-password` (sends email).
- Change own password in Settings (current + new + confirm).
- Cannot self-request password reset via forgot-password flow.

---

## 8. Phase 5 — Creating staff and students

**API:** `POST /api/create-staff`  
**Auth:** Caller must `canManageUniversity(university_id)` (University Admin for their uni, or Uniflow Admin).

### Staff / student creation flow

1. University Admin submits name, email, role, department (and level for students).
2. Server creates a Supabase auth user with a generated bootstrap password (not returned to the UI).
3. Server inserts a `profiles` row with role, `university_id`, `department_id`, and `level` for students.
4. Server generates a recovery link and sends the account setup/reset email through the configured email flow.
5. UI reports whether the profile was created and whether email delivery succeeded.

### Role-specific notes

| Role       | Level required | App routing                                                        |
| ---------- | -------------- | ------------------------------------------------------------------ |
| `student`  | Yes (100–500)  | `(student)` tab group                                              |
| `lecturer` | No             | `(lecturer)` tab group                                             |
| `dean`     | No             | `(lecturer)` tab group; target is lecturer identity + faculty-scoped title (`faculties.dean_id`) |
| `hod`      | No             | `(lecturer)` tab group; target is lecturer identity + department-scoped title (`departments.hod_id`) |
| Level Advisor | No          | `(lecturer)` tab group; target is lecturer identity + department-level assignment |

### First-time user path to the app

```mermaid
sequenceDiagram
  participant UniAdmin as University Admin
  participant API as /api/create-staff
  participant DB as Supabase
  participant User as Student / Lecturer
  participant App as Mobile app

  UniAdmin->>API: Create student or lecturer
  API->>DB: auth.admin.createUser + profiles insert
  API->>DB: resetPasswordForEmail
  API-->>UniAdmin: emailSent: true
  User->>User: Open email → /reset-password
  User->>User: Set password
  User->>App: Install app → login
  App->>App: Route by role
```

---

## 9. Phase 6 — Mobile app

### Who can use the app

- ✅ `student`, `lecturer`, `dean`, `hod`
- ❌ `uniflow_admin`, `university_admin`

Blocked users see: _“This app is for lecturers, students, deans, and HODs only. Admin accounts must use the web portal.”_

### Authentication flow

**Sign in (`store/useAuthStore.ts`)**

1. `signInWithPassword` (email trimmed/lowercased).
2. Load `profiles` with university, department, and faculty joins.
3. `enrichProfile()` — for deans/HODs, resolves faculty/department from leadership tables if not on profile directly.
4. Check `hasMobileAppAccess(role)` → else sign out.
5. Check `is_active` → else sign out with deactivation message.
6. Store user + enriched profile in Zustand.

**Session on launch**

`hydrateSession()` re-validates role and active status; signs out if either check fails.

### Routing (`app/_layout.tsx` AuthGuard)

| Condition                            | Destination     |
| ------------------------------------ | --------------- |
| Not authenticated                    | `/login`        |
| Role is `lecturer`, `dean`, or `hod` | `/(lecturer)/*` |
| Role is `student`                    | `/(student)/*`  |

Current app code has **no separate Dean/HOD app shell** — both roles use lecturer navigation and screens, with role labels surfaced by `getMobileRoleLabel()`. This is consistent with the product rule that Dean/HOD are lecturers. Their additional faculty/department web scopes and the Level Advisor role are not implemented.

### App structure

Both `(student)` and `(lecturer)` groups share the same tab layout:

| Tab           | Screen              | Purpose                                             |
| ------------- | ------------------- | --------------------------------------------------- |
| Home          | `index.tsx`         | Dashboard / overview for the role                   |
| Timetable     | `timetable.tsx`     | Weekly schedule                                     |
| Courses       | `courses.tsx`       | Enrolled or assigned courses                        |
| Resources     | `resources.tsx`     | Learning resources                                  |
| Profile       | `profile.tsx`       | Account info, change password (hidden from tab bar) |
| Notifications | `notifications.tsx` | Real-time notifications (hidden from tab bar)       |

### Forgot password (mobile only self-service reset)

1. User taps “Forgot password?” on app login.
2. App calls `{WEB_APP_URL}/api/public/request-password-reset` with `portal: "mobile"`.
3. API only sends email if the matched profile has a mobile-app role.
4. User opens the link in a browser and completes the recovery flow on web `/reset-password`.
5. User returns to app and signs in.

### Dean, HOD, and Level Advisor in practice

| Role       | Data enrichment                               | App experience              |
| ---------- | --------------------------------------------- | --------------------------- |
| `lecturer` | Department/faculty from profile               | Lecturer tabs               |
| `dean`     | Faculty resolved from `faculties.dean_id`     | Lecturer tabs, label “Dean” |
| `hod`      | Department resolved from `departments.hod_id` | Lecturer tabs, label “HOD”  |
| Level Advisor | Target: assigned department level | Lecturer tabs plus level-scoped admin access (not implemented) |
| `student`  | Level, department, enrollments                | Student tabs                |

```mermaid
flowchart TB
  subgraph auth [App auth]
    Login[login.tsx]
    Hydrate[hydrateSession]
    RoleCheck{hasMobileAppAccess?}
    ActiveCheck{is_active?}
  end

  subgraph routes [Route groups]
    Lecturer["(lecturer): lecturer / dean / hod"]
    Student["(student): student"]
  end

  Login --> RoleCheck
  Hydrate --> RoleCheck
  RoleCheck -->|no| Block[Sign out — web portal only]
  RoleCheck -->|yes| ActiveCheck
  ActiveCheck -->|no| Deactivated[Sign out — contact uni admin]
  ActiveCheck -->|yes| Route{Role?}
  Route -->|student| Student
  Route -->|lecturer/dean/hod| Lecturer
```

---

## 10. Password and security policies

### Self-service forgot password

| Portal                 | Allowed?                                 |
| ---------------------- | ---------------------------------------- |
| Mobile app             | ✅ Mobile roles only                     |
| Uniflow Admin login    | ❌ Contact another Uniflow administrator |
| University Admin login | ❌ Contact Uniflow administrator         |

### Admin-initiated reset (email link)

| Initiator        | Target           | Reset URL pattern                                |
| ---------------- | ---------------- | ------------------------------------------------ |
| Uniflow Admin    | University admin | `/reset-password?university={shortname}`         |
| Uniflow Admin    | Any user via API | Role-based URL from `passwordResetUrlForProfile` |
| University Admin | Staff / students | `{APP_URL}/reset-password`                       |

### In-session password change (Settings)

Available on all admin settings pages and in the mobile app profile:

1. Enter **current password** (re-authenticate via `signInWithPassword`).
2. Enter new + confirm password (min 6 characters).
3. `updateUser({ password })`.

### Recovery (email link) password set

Used for first-time setup and admin-initiated resets:

1. User opens email link with `token_hash` / `code` / `type=recovery`.
2. Client establishes a **recovery session** (tap “Continue to reset password” when prompted).
3. User sets new password — **no current password field**.
4. Session is cleared; user signs in fresh.

> If “Current password required” appears on the reset page, the recovery link was not verified. Open the email link again and complete the “Continue” step before setting a new password.

---

## 11. Notifications and real-time

- **Web portals** have notifications pages subscribed to Supabase realtime channels.
- **Mobile app** registers push notifications via `usePushNotifications` and has per-role notification screens.
- University Admin can surface activity through the portal overview and notifications.

---

## 12. Quick reference

### URLs cheat sheet

| Actor            | Login                                            | After login                      |
| ---------------- | ------------------------------------------------ | -------------------------------- |
| Public           | `uniflowapp.xyz/register`                        | —                                |
| Uniflow Admin    | `uniflowapp.xyz/login` or `admin.uniflowapp.xyz` | `/(dashboard)`                   |
| University Admin | `{short}-admin.uniflowapp.xyz/login`             | `/` (overview)                   |
| Mobile user      | App login screen                                 | `(student)` or `(lecturer)` tabs |

### Key API routes

| Endpoint                                  | Who calls it                | Purpose                                        |
| ----------------------------------------- | --------------------------- | ---------------------------------------------- |
| `POST /api/approve-university`            | Uniflow Admin               | Create uni + university_admin + approval email |
| `POST /api/reject-university`             | Uniflow Admin               | Reject application                             |
| `POST /api/create-staff`                  | University Admin            | Create lecturer/dean/hod/student + reset email |
| `POST /api/reset-password`                | Uniflow or University Admin | Send reset email to any profile                |
| `POST /api/public/request-password-reset` | Mobile app                  | Self-service reset for mobile roles            |
| `POST /api/auth/verify-portal`            | Web login pages             | Enforce portal/role match                      |

### Data relationships (simplified)

```
universities
  └── faculties
        └── departments
              ├── courses
              ├── timetable_slots
              ├── students (profiles.role = student)
              └── lecturers (profiles.role = lecturer | dean | hod)

university_registrations  →  (approve)  →  universities + university_admin profile
```

---

## Summary

| Stage         | Actor                           | Platform                       | Outcome                                      |
| ------------- | ------------------------------- | ------------------------------ | -------------------------------------------- |
| Register      | University rep                  | `uniflowapp.xyz`               | Pending application                          |
| Approve       | Uniflow Admin                   | Dashboard                      | Live portal + university_admin account       |
| Configure     | University Admin                | `{short}-admin.uniflowapp.xyz` | Faculties, staff, students, timetables       |
| Onboard users | University Admin                | Web API                        | Staff/students receive set-password emails   |
| Daily use     | Student / Lecturer | Mobile app                     | Timetable, courses, resources, notifications |

Uniflow Admin **governs the platform and onboards universities**. University Admin maintains Dean officers and assigns Deans; that assignment also includes the same Dean lecturer identity in the faculty lecturer pool with the Dean title. Dean maintains faculty HOD officers, creates departments, assigns HODs (each lecturer may lead only one department; each same HOD lecturer identity enters the faculty pool with HOD title), and creates accounts for other faculty-wide lecturers only; the Dean is not added a second time. HOD creates levels, selects Level Advisors from the lecturer pool, owns department offerings/timetables, publishes course choices, and has department-wide access to teaching assignments. The Level Advisor accesses assignments for that level, creates student accounts from supplied information, adds students, and appoints its Class Rep and Assistant Class Rep. Students select which published offerings they take in the app. HOD chooses when course selection opens; the window closes automatically at the start of exam week on the University Admin-published university-wide academic calendar, and the cutoff moves if the date changes. Dean, HOD, and Level Advisor are lecturer identities with additional scoped titles; a lecturer may hold only one of those special roles at a time. The mobile app serves students and lecturers. Current code routes Dean/HOD into lecturer screens, but delegated web scopes and Level Advisor/level workflows are not implemented. Exact account information fields remain deferred.
