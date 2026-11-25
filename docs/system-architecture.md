# UniFlow System Architecture and Workflow Reference

**Status:** Product framing, minimum account data, and workflow decisions are owner-approved through 2026-11-03; implementation and production conformance are not yet verified

**Last repository review:** 2026-10-28

**Authority:** Intended to be the canonical product workflow, backend, API, data, authorization, and routing reference for UniFlow. Read it before changing or adding APIs, backend services, database/RLS behavior, integrations, or system flows. Update it with approved behavior and the implemented contract in the same change.

**Evidence limit:** Static repository review only. The deployed Supabase schema, migration history, RLS policies, secrets/configuration, external email delivery, and production host behavior were not queried or runtime-verified.

This document combines implementation evidence with product intent. Labels distinguish the two. The owner-approved problem statement, first-release goals, and minimum account fields are maintained in [workflow-review.md](workflow-review.md). Confirmed product intent includes pre-submit email one-time-code verification plus a separate post-submit application-received email for university registration; class-status reporting by Class Reps, Assistant Class Reps, and Lecturers without a separate verification step, with the latest saved authorized report current and prior reports retained as history; Dean/HOD/Level Advisor as lecturer identities with scoped titles; level-based student and representative management; and platform notifications. Students can view class information, receive updates, and access course materials only for course offerings in which they are enrolled, but cannot report class status. Assignment submission is intended but unsupported in the inspected app. Product decisions in the workflow review are owner-approved; remaining technical specification and implementation gaps are identified separately and are not implemented in the current code. Technical defaults selected under the owner-delegated decision authority are the current implementation direction; they remain subject to provider/security feasibility checks and are distinct from product rules the owner explicitly confirmed.

## 1. Reading this document

- For a plain-language explanation of each UML/UML-aligned view and how to trace a workflow through the architecture, see [System architecture and UML guide](system-architecture-uml-guide.md). For reusing the method in another codebase, see the [copyable system-workflow prompt](prompts/system-workflow-architecture-prompt.md).
- **Implemented:** supported by current repository code or checked-in SQL. This does not prove production deployment.
- **Intended:** product behavior explicitly confirmed by the user, but implementation may still need reconciliation.
- **Unresolved:** code or documentation is ambiguous, or a product decision remains open.
- **Gap:** the intended workflow is not fully supported, is unsafe, or is inconsistent across code paths.
- **Conceptual model:** UML view of the domain inferred from current queries and migrations. It is not a substitute for the production database schema.

The diagrams use complementary UML views: use-case-style, deployment, component, activity, sequence, class, and state. Mermaid renders the actor/use-case and activity views as flowcharts. These views describe different aspects of one system and should be read together; unrelated UML diagram types are omitted rather than adding diagrams without a useful system question to answer.

## 2. System purpose and actors

UniFlow coordinates academic setup and everyday teaching/class information across a public website, two web administration portals, a student/lecturer mobile app, and Supabase services.

| Actor                            | Main goals                                                                                                                               | Surface                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| University representative        | Submit an institution application and receive its outcome                                                                                | Public web                                                                                    |
| Uniflow Admin (Soldbay operator) | Review applications, provision universities, manage platform access                                                                      | `admin.uniflowapp.xyz` web portal                                                             |
| University Admin                 | Manage university-wide structure, view academic operations, resources, and university settings; inherited descendant data is read-only    | University-specific web portal                                                                |
| Student                          | See class information and updates, view courses/materials/resources/notifications; assignment submission is intended but not implemented | Mobile app                                                                                    |
| Lecturer                         | See teaching schedule, report class status, manage/view courses and resources; target includes assignments for assigned offerings        | Mobile app                                                                                    |
| Dean                             | Lecturer capabilities plus faculty-scoped administration                                                                                | Lecturer title with intended web scope; current code routes Dean into mobile lecturer experience |
| HOD                              | Lecturer capabilities plus department-scoped administration                                                                             | Lecturer title with intended web scope; current code routes HOD into mobile lecturer experience |
| Level Advisor                    | Lecturer capabilities plus assigned-level student and representative management                                                        | Lecturer title scoped to a department level; not implemented                                  |
| Class Rep / Assistant Class Rep  | Student cohort appointments with equal class-status reporting permissions; both always available                                         | Intended mobile capability assigned to students and scoped to a level/cohort; not implemented |
| External services                | Authentication, database/API, file storage, realtime events, email                                                                       | Supabase and configured email provider                                                        |

### Academic administration hierarchy (target workflow; delegation not implemented)

```mermaid
flowchart TD
  UA -->|creates faculties; maintains Dean list and assigns Deans| FA[Dean]
  FA -->|creates departments; maintains HOD list and assigns HODs| DA[HOD]
  FA -->|creates accounts for other lecturers| L[Faculty lecturer pool]
  FA -->|assigns HOD; same HOD lecturer identity joins pool with HOD title| L
  DA -->|creates levels; selects Level Advisor from faculty pool| LA[Level Advisor]
  DA -->|department-wide teaching assignment access| L
  LA -->|assigned-level teaching assignment access| L
  LA -->|creates student accounts; appoints Class Rep and Assistant Class Rep| Students[Level students and reps]
  L --> Students
```

The intended administration structure is **University Admin → Dean → HOD → Level Advisor → Students**, with Lecturers held in a faculty-wide pool and assignable to work across departments. University Admin creates faculties, maintains the list of Dean officers, assigns Deans, and sets/publishes the university-wide academic calendar, including exam-week dates. Each Dean maintains the HOD officer list for their faculty and assigns HODs to departments. When University Admin assigns a Dean, that same lecturer account is included in the faculty lecturer pool and tagged with the Dean title; it is not created a second time. When a Dean assigns an HOD, that same HOD lecturer account is included in the faculty lecturer pool and tagged with the HOD title; it is not created a second time. The Dean's faculty office creates accounts for other lecturers in the pool. HOD creates department levels and selects a lecturer from the pool as Level Advisor for each level; the assignment remains active until HOD replaces the advisor. HOD owns department course offerings and timetables and publishes course choices to each level. Students select offerings from their level's published list in the mobile app and are enrolled only in selected offerings. HOD chooses when student course selection opens; students may add/drop until the window closes automatically at the start of exam week on the University Admin-published university-wide academic calendar; if University Admin updates the exam-week date, the cutoff moves with it even after selection opens; after the current cutoff, selections are locked for that exam period. HOD has department-wide access to lecturer teaching assignments, while the Level Advisor has access within the assigned level. The Level Advisor creates student UniFlow accounts from the information supplied during student creation and appoints that level's Class Rep and Assistant Class Rep. Minimum account information is owner-approved in [workflow-review.md](workflow-review.md); the conceptual data model below reflects that intent without asserting deployed schema. Dean, HOD, and Level Advisor are lecturer identities with additional scoped titles/assignments, not separate base identities. The current code does not implement these delegated scopes or level-advisor workflows.

### Inherited visibility and edit boundaries (target policy)

Roles above a data scope inherit **read access** to the academic information below them, but that inherited visibility does not grant edit permission. Each role edits only the records and actions delegated to its own scope, with the shared HOD/Level Advisor teaching-assignment access as the explicit exception.

| Role | Inherited read access | Write access in its own scope |
| --- | --- | --- |
| University Admin | All university-level information across faculties, departments, levels, lecturers, students, advisors, and representatives | University setup; create faculties, maintain Dean officer list, assign Deans, and set/publish the university-wide academic calendar. Descendant records remain read-only through inheritance. |
| Dean | Assigned faculty and all descendant departments, lecturers, students, Level Advisors, and Class Reps | Manage assigned faculty; maintain HOD officer list, create departments and assign HODs, and create/manage faculty lecturer accounts. Descendant information remains read-only through inheritance. |
| HOD | Assigned department, levels, faculty lecturers, Level Advisors, students, and representatives; student and representative lists are view-only | Manage department structure; create levels, select Level Advisors from faculty lecturers, manage department course offerings and timetables, publish course choices per level, and choose when course selection opens (the University Admin-published exam-week date determines the automatic close). Shares teaching-assignment edit access with the assigned Level Advisor. Does not edit student membership or representative appointments. |
| Level Advisor | Assigned level, its students and representatives, and teaching assignments for that level | Create student UniFlow accounts and add them to the assigned level, appoint its Class Rep and Assistant Class Rep, and edit teaching assignments within the assigned level. |
| Lecturer | Assigned teaching work and its students/class information | Manage assigned teaching work and report class status; no inherited administrative write access. |
| Student | Their own learning information and published class information | Select offerings published for their level to enroll in them; submit assignments/material interactions when supported; cannot edit roster or report class status. |
| Class Rep / Assistant Class Rep | Student read access plus own appointed level's class information | Same as Student plus report class status for the appointed level; no roster editing. |

Uniflow Admin's platform-wide operations are defined separately from this university academic hierarchy. The repository currently does not implement descendant read inheritance or these scoped write boundaries; its University Admin paths remain broadly university-authorized.

#### UML activity/access view — inherited read and scoped edits

```mermaid
flowchart TD
  UA[University Admin] -->|write university/faculty setup| F[Faculties and Dean assignments]
  UA -.->|read only| All[All descendant university information]
  Dean[Dean] -->|write faculty setup, HOD officer list, and lecturer pool| D[Departments, HOD assignments, and faculty lecturers]
  Dean -.->|read only| DP[Department lecturers, students, advisors, reps]
  HOD[HOD] -->|write department setup| L[Levels and Level Advisor selection from lecturer pool]
  HOD -.->|read only| R[Student and representative lists]
  HOD -->|shared scoped edit| T[Lecturer teaching assignments]
  Advisor[Level Advisor] -->|create student accounts and add to assigned level| S[Student membership]
  Advisor -->|appoint| Reps[Class Rep and Assistant Class Rep]
  Advisor -->|shared scoped edit| T
```

Dashed connectors represent inherited visibility without edit rights. Solid connectors represent each role's delegated writes; teaching assignments are the explicit shared HOD/Level Advisor exception, scoped to department and assigned level respectively.

### Role identity and scoped capability model

The target uses one lecturer identity with additional scoped administrative titles, plus students with scoped representative appointments:

| Application role    | Intended surface and scope                                                                         | Repository status                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Uniflow Admin       | Web; platform-wide                                                                                 | Implemented as `uniflow_admin` profile role and admin subdomain                                                    |
| University Admin    | Web; university-wide                                                                               | Implemented as `university_admin` plus a `university_admins` record                                                |
| Dean title          | Lecturer identity + mobile teaching + faculty-scoped web administration; creates departments, manages faculty lecturer pool, and maintains/assigns HOD officers | Current `profiles.role=dean` and faculty link; mobile route exists, scoped web authorization does not |
| HOD title           | Lecturer identity + mobile teaching + department-scoped web administration; creates levels, selects Level Advisors from the faculty lecturer pool, manages offerings/timetables | Current `profiles.role=hod` and department link; mobile route exists, scoped web authorization does not |
| Level Advisor       | Lecturer identity + assigned-level student account creation and representative appointments | Not represented in current role model or authorization                                                            |
| Lecturer            | Mobile; assigned teaching work                                                                     | Implemented as mobile staff role                                                                                   |
| Student             | Mobile; enrolled student                                                                           | Implemented as mobile role; view/learning actions only for class status workflow                                   |
| Class Rep           | Mobile; student plus cohort representative capability                                              | Intended, not implemented                                                                                          |
| Assistant Class Rep | Mobile; same representative permissions as Class Rep, acting as backup when the rep is unavailable | Intended, not implemented                                                                                          |

**Identity versus scoped titles:** Supabase Auth identifies one person/account. Dean, HOD, and Level Advisor are lecturers with additional scoped titles/assignments that grant authority over a faculty, department, or level. In the target model, those titles do not replace the lecturer identity. The current repository instead stores Dean/HOD as distinct `profiles.role` values; reconcile that implementation with the target before designing the role migration. Students remain student identities and receive Class Rep/Assistant permissions through separate scoped appointments. Authorization must check the relevant scope at the API/RLS boundary.

**Cardinality and appointment rule:** a lecturer may hold only one active special scoped role at a time across Dean, HOD, and Level Advisor assignments. Each faculty has one active Dean assignment. Each department has one active HOD assignment, and one lecturer may be HOD for only one department at a time. Replacing either leader ends the previous scoped assignment and activates the replacement; the replaced person remains a lecturer identity and stays in the faculty pool. Teaching assignments are managed separately from leadership appointments. Each department level has one Level Advisor assignment; the selected advisor remains assigned until HOD replaces them, with no academic-session auto-expiry. Replacing the advisor ends the previous assignment and activates the new one. The scope is department + level within its university. Each level has one Class Rep and one Assistant Class Rep; their appointments remain active until replaced, are not tied to an academic-session end date, and a student may hold only one representative position in one department level at a time, never both positions simultaneously.

### UML use-case view

```mermaid
flowchart LR
  Rep[University representative]
  SA[Uniflow Admin]
  UA[University Admin]
  Student[Student]
  Lecturer[Lecturer]
  Governance[Dean / HOD / Level Advisor]
  ClassRep[Class Rep / Assistant Class Rep]
  Mail[Email provider]
  DB[(Supabase platform)]

  subgraph Web[UniFlow Web]
    Register((Submit university application))
    Review((Review / approve / reject application))
    Setup((Configure academic structure))
    Accounts((Manage student and staff accounts))
    Schedule((Manage courses and timetable))
  end
  subgraph Mobile[UniFlow Mobile]
    Today((View today's classes and updates))
    Report((Report class status))
    Learning((View courses and resources; assignment submission intended but unsupported))
  end

  Rep --> Register
  SA --> Review
  UA --> Setup
  UA --> Accounts
  UA --> Schedule
  Student --> Today
  Student --> Learning
  Lecturer --> Today
  Lecturer --> Report
  Lecturer --> Learning
  Governance --> Setup
  ClassRep --> Today
  ClassRep --> Report
  UA --> Setup
  UA --> Accounts
  Register --> DB
  Review --> DB
  Setup --> DB
  Accounts --> DB
  Schedule --> DB
  Today --> DB
  Report --> DB
  Learning --> DB
  Review --> Mail
  Accounts --> Mail
```

This view represents primary goals, not every page or administrative subtask. Dean/HOD/Level Advisor are lecturers with scoped administrative capabilities; Class Rep and Assistant Class Rep remain students with additional level appointments; together with all lecturers they may report class status without a separate verification step. The Level Advisor manages student membership and representative appointments for the assigned level. Ordinary students have no report or confirmation use case. Assignment submission is intended but not implemented in the inspected app.

## 3. Deployment and trust boundaries

### UML deployment view

```mermaid
flowchart TB
  Browser[Browser]
  Phone[Expo mobile app]
  Web[Next.js web application]
  SSR[Next.js server components / server client]
  API[Next.js route handlers]
  WebClient[Web browser Supabase client]
  MobileSDK[React Native Supabase client]
  Auth[Supabase Auth]
  DB[(Supabase Postgres + PostgREST + RLS)]
  RT[Supabase Realtime]
  Storage[Supabase Storage]
  Mail[Configured email provider]

  Browser -->|HTTPS; host selects portal| Web
  Phone -->|HTTPS| MobileSDK
  Web --> SSR
  Web --> WebClient
  Web --> API
  SSR -->|user session/JWT| Auth
  SSR -->|user-scoped queries| DB
  WebClient -->|public key + user JWT| Auth
  WebClient -->|Data API; RLS applies| DB
  MobileSDK -->|public key + user JWT| Auth
  MobileSDK -->|Data API; RLS applies| DB
  API -->|verify user/role before privileged work| Auth
  API -->|service-role client bypasses RLS| DB
  DB --> RT
  WebClient --> RT
  MobileSDK --> RT
  Web --> Storage
  MobileSDK --> Storage
  API --> Mail
```

**Security boundary:** `createAdminClient()` uses `SUPABASE_SERVICE_ROLE_KEY`, which bypasses RLS. Every route using it must authenticate the caller and authorize the specific operation and tenant before privileged reads/writes. Browser/mobile clients use the public key and rely on RLS for row access. A page/proxy guard is not a replacement for API authorization.

**Current topology evidence:** mobile uses Supabase Auth/Data/Storage and subscribes to realtime changes. Web uses browser/server Supabase clients and Next.js route handlers. The exact email provider and production environment values are configuration-dependent and must not be copied here.

## 4. Application routing and surfaces

### Web host and route mapping

| Host / route family                                    | Purpose                      | Current implementation notes                                                                                                                                         |
| ------------------------------------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uniflowapp.xyz/`                                      | Public marketing site        | Public apex routes are allow-listed in `uniflow-web/src/proxy.ts`.                                                                                                   |
| `uniflowapp.xyz/register`                              | University application       | Inserts `university_registrations` through Supabase, then calls public email API.                                                                                    |
| `admin.uniflowapp.xyz/login`                           | Uniflow Admin authentication | `admin` host routes dashboard paths; apex `/login` is not this admin login route.                                                                                    |
| `admin.uniflowapp.xyz/dashboard`                       | Platform dashboard           | Summary and links to registrations, universities, platform notifications placeholder, settings. Notifications are confirmed product scope, not implemented here yet. |
| `admin.uniflowapp.xyz/dashboard/registrations`         | Review applications          | Approval is guarded; rejection endpoint currently is not.                                                                                                            |
| `{short_name}-admin.uniflowapp.xyz/login`              | University Admin sign-in     | Rewrites internally to `/u/login`; validates role/admin record and subdomain match.                                                                                  |
| `{short_name}-admin.uniflowapp.xyz/` and portal routes | University operations        | Rewrites to `/u` and `/u/*`; academic and account management.                                                                                                        |
| `/api/*`                                               | Next.js APIs                 | Proxy explicitly passes these requests through without page/host authorization; each handler must authenticate and authorize its caller.                             |

University portal pages in the route tree: overview, faculties, departments, lecturers, students, courses, timetable, resources, notifications, settings, login, and reset-password. Today the portal guard admits university admins only. Add Dean faculty-scoped, HOD department-scoped, and Level Advisor assigned-level access. Dean/HOD/Level Advisor retain lecturer mobile capabilities because they are lecturers. Uniflow Admin pages: dashboard, registrations, universities, notifications, and settings.

### UML mobile route/activity view

```mermaid
flowchart TD
  Launch[App launch] --> Restore[Restore Supabase session]
  Restore --> Valid{Profile exists, active, mobile role allowed?}
  Valid -->|No| Auth[Login / forgot password]
  Valid -->|Student without appointment| ST[Student tab group]
  Valid -->|Student with Class Rep appointment| CR[Student tab group plus class-status reporting]
  Valid -->|Student with Assistant appointment| AR[Student tab group plus class-status reporting]
  Valid -->|Lecturer, including Dean/HOD/Level Advisor title| LT[Lecturer tab group; teaching and status reporting]
  Auth --> SignIn[Email and password]
  SignIn --> Valid
  ST --> SHome[Today]
  ST --> STimetable[Timetable]
  ST --> SCourses[Courses]
  ST --> SResources[Resources]
  LT --> LHome[Today]
  LT --> LTimetable[Timetable]
  LT --> LCourses[Courses]
  LT --> LResources[Resources]
  SHome -. header/action .-> Notifications[Notifications]
  STimetable -. header/action .-> Profile[Profile]
  LHome -. header/action .-> Notifications
  LTimetable -. header/action .-> Profile
```

Notifications and profile are available outside the four main tabs. Mobile session hydration rechecks role and active status. Dean/HOD's current lecturer route is consistent with their lecturer identity; the target adds scoped web administration, and Level Advisor requires a new scoped assignment. Current code has no Level Advisor or Class Rep/Assistant Class Rep assignment model. Representative report controls must appear only for appointed students, while database policies must independently enforce the appointment and department-level/slot scope; a client-side route check is not authorization.

## 5. Component and package responsibilities

### UML component view

```mermaid
flowchart LR
  subgraph Clients[Presentation clients]
    PublicWeb[Public site / registration]
    UniPortal[University Admin portal]
    PlatformPortal[Uniflow Admin portal]
    StudentApp[Student app]
    StaffApp[Lecturer app]
    StudentRep[Student app with rep appointment]
  end
  subgraph Backend[Backend capabilities]
    Auth[Supabase Auth]
    DataAPI[Supabase PostgREST + RLS]
    Functions[Postgres RPC/functions]
    Files[Supabase Storage policies]
    Events[Supabase Realtime]
    WebAPI[Next.js API routes]
    Mailer[Email integration]
  end
  DB[(Postgres data)]

  PublicWeb --> DataAPI
  PublicWeb --> WebAPI
  UniPortal --> DataAPI
  UniPortal --> WebAPI
  PlatformPortal --> DataAPI
  PlatformPortal --> WebAPI
  StudentApp --> Auth
  StudentApp --> DataAPI
  StudentApp --> Functions
  StudentApp --> Files
  StudentApp --> Events
  StaffApp --> Auth
  StaffApp --> DataAPI
  StaffApp --> Files
  StaffApp --> Events
  StudentRep --> Auth
  StudentRep --> DataAPI
  StudentRep --> Events
  WebAPI --> Auth
  WebAPI --> DataAPI
  WebAPI --> Mailer
  DataAPI --> DB
  Functions --> DB
  Files --> DB
  Events --> DB
```

This is a logical UML component view. It does not imply that all operations go through the Next.js API: many web/mobile reads and writes call Supabase directly.

### Current API boundary rule

1. Use the authenticated user's Supabase JWT for user-scoped operations and let RLS enforce tenant/row boundaries.
2. Use a Next.js API when server-only secrets, multi-step privileged operations, external integrations, or server validation are required.
3. Any service-role route must validate input, authenticate and authorize the caller, scope data to the authorized university/record, handle partial failures, and return an explicit result. Never trust a client-supplied `university_id` without checking it against the authenticated user's allowed tenant.
4. For new APIs, document method/path, caller, auth/role/tenant rule, request/response shape, validation, data effects, errors, idempotency, rate limits, and verification before implementation.

## 6. Core data model

### UML conceptual class diagram

```mermaid
classDiagram
  class University {
    +id
    +name
    +short_name
  }
  class Registration {
    +id
    +university_name
    +short_name
    +official_email
    +status
    +rejection_reason
  }
  class Profile {
    +id
    +university_id
    +role
    +full_name
    +email
    +is_active
    +department_id
    +faculty_id
    +level
  }
  class UniversityAdmin {
    +id
    +user_id
    +university_id
  }
  class Faculty {
    +id
    +university_id
    +dean_id
  }
  class Department {
    +id
    +university_id
    +faculty
    +hod_id
  }
  class FacultyLecturerMembership {
    +lecturer_id
    +faculty_id
    +is_active
  }
  class Course {
    +id
    +university_id
    +department_id
    +code
    +level
    +semester
  }
  class CourseOffering {
    +id
    +course_id
    +lecturer_id (current implementation)
    +academic_session
    +semester
    +is_active
  }
  class CourseOfferingLecturerAssignment {
    +course_offering_id
    +lecturer_id
    +is_active
  }
  class LecturerCourseLegacy {
    +course_id
    +lecturer_id
    +academic_session
    +semester
    +is_active
  }
  class TimetableSlot {
    +id
    +course_id
    +course_offering_id
    +lecturer_id
    +day_time_venue
  }
  class Enrollment {
    +id
    +student_id
    +course_id
    +course_offering_id
    +is_active
  }
  class ClassUpdate {
    +id
    +timetable_id
    +university_id
    +reported_by
    +status
    +update_date
    +current_report_id
    +upvotes (legacy)
    +is_verified (legacy)
  }
  class ClassStatusReport {
    +id
    +class_update_id
    +reported_by
    +status
    +reported_at
    +message
    +new_venue
    +new_start_time
    +delay_minutes
  }
  class Resource {
    +id
    +university_id
    +course_id (current implementation)
    +course_offering_id (target scope)
    +uploaded_by
    +is_approved
    +visibility_state (target lifecycle)
  }
  class Assignment {
    +id
    +course_offering_id
    +created_by_lecturer_id
    +deadline
    +response_type: file | text
    +file_count_mode: single | multiple (for file response)
    +max_files_per_submission (lecturer-set when multiple)
    +accepted_file_types: pdf | doc | docx (lecturer-selected subset)
    +late_submissions_allowed: false by default
    +status: draft | published | withdrawn
  }
  class AssignmentSubmission {
    +id
    +assignment_id
    +student_id
    +submitted_at
    +late_status
  }
  University "1" --> "0..*" Profile : tenant
  University "1" --> "0..*" Faculty
  University "1" --> "0..*" Department
  University "1" --> "0..*" Course
  University "1" --> "0..*" CourseOffering
  University "1" --> "0..*" TimetableSlot
  University "1" --> "0..*" ClassUpdate
  Faculty "1" --> "0..*" Department
  Faculty "1" --> "0..*" FacultyLecturerMembership : faculty lecturer pool
  Profile "1" --> "0..*" FacultyLecturerMembership : lecturer membership
  Department "1" --> "0..*" Course
  Course "1" --> "0..*" CourseOffering
  Course "1" --> "0..*" TimetableSlot
  CourseOffering "1" --> "0..*" TimetableSlot
  Profile "1" --> "0..*" CourseOfferingLecturerAssignment : lecturer identity
  CourseOffering "1" --> "0..*" CourseOfferingLecturerAssignment : assigned lecturer(s)
  Profile --> Enrollment : student enrollment
  CourseOffering "1" --> "0..*" Enrollment
  TimetableSlot "1" --> "0..*" ClassUpdate : one current status per date
  ClassUpdate "1" --> "1..*" ClassStatusReport : retained report history
  ClassUpdate --> ClassStatusReport : current report is latest saved report
  Profile --> ClassStatusReport : authorized reporter
  Course "1" --> "0..*" Resource : current data linkage
  CourseOffering "1" --> "0..*" Resource : target scope, visible to enrolled students
  Profile --> Resource : uploader
  CourseOffering "1" --> "0..*" Assignment : target; managed by assigned lecturers
  Assignment "1" --> "0..*" AssignmentSubmission : target submissions
  Profile --> AssignmentSubmission : student submitter
```

### Proposed scoped role-assignment model (not implemented)

```mermaid
classDiagram
  class FacultyTitleAssignment {
    +lecturer_id
    +faculty_id
    +title: dean
    +starts_at
    +ends_at
    +is_active
  }
  class DepartmentTitleAssignment {
    +lecturer_id
    +department_id
    +title: hod
    +starts_at
    +ends_at
    +is_active
  }
  class DepartmentLevel {
    +id
    +department_id
    +level_code
  }
  class LevelAdvisorAssignment {
    +lecturer_id
    +department_level_id
    +starts_at
    +ends_at
    +is_active
  }
  class LecturerIdentity {
    +profile_id
    +university_id
  }
  class StudentIdentity {
    +profile_id
    +university_id
    +institutional_student_identifier (optional target)
  }
  class StudentLevelMembership {
    +student_id
    +department_level_id
    +added_by_advisor_id
    +is_active
  }
  class RepresentativeAppointment {
    +student_id
    +department_level_id
    +position: class_rep | assistant
    +starts_at
    +ends_at
    +is_active
  }
  FacultyTitleAssignment --> LecturerIdentity : Dean title on same lecturer identity
  FacultyTitleAssignment --> Faculty : faculty scope, at most one active Dean
  DepartmentTitleAssignment --> LecturerIdentity : HOD title on same lecturer identity
  DepartmentTitleAssignment --> Department : department scope, at most one active HOD
  DepartmentLevel --> Department : level belongs to department
  LevelAdvisorAssignment --> LecturerIdentity : advisor is lecturer
  LevelAdvisorAssignment --> DepartmentLevel : assigned to level
  StudentIdentity "1" --> "0..*" StudentLevelMembership : student membership
  LecturerIdentity "1" --> "0..*" StudentLevelMembership : added by advisor
  DepartmentLevel "1" --> "0..*" StudentLevelMembership : contains students
  StudentIdentity "1" --> "0..*" RepresentativeAppointment : student appointee
  DepartmentLevel "1" --> "0..2" RepresentativeAppointment : one per position
```

This is a design proposal, not current schema. The target faculty lecturer pool requires a faculty-to-lecturer membership relationship, while department teaching assignments can associate a lecturer with offerings in multiple departments. A course offering may have multiple lecturer assignments; any lecturer assigned to an offering may manage its materials. Student-only deletion keeps the material recoverable for lecturers; restore to lecturer review and restore to students are separate actions. Permanent deletion makes it inaccessible to both roles. Physical object deletion and retention behavior still need technical specification. Each department has one active HOD, and a lecturer may be HOD for only one department at a time. HOD creates each department level and selects one Level Advisor from the faculty lecturer pool; a lecturer assigned as Level Advisor cannot simultaneously hold the Dean or HOD title. That assignment remains active until the HOD replaces the advisor, without automatic academic-session expiry. The Level Advisor creates student UniFlow accounts from the information entered during creation, adds them to that level, and appoints one Class Rep plus one Assistant Class Rep. Minimum account information is owner-approved in [workflow-review.md](workflow-review.md); it is product intent, not evidence of current or deployed columns. Enforce at most one active Level Advisor assignment per department level and at most one active special scoped role across all three title-assignment types; when HOD replaces the advisor, end the prior assignment and activate the replacement; enforce at most one active representative per position in a level, and prevent one student from holding both positions in the same level. Both reps have equal permissions and are available at all times; the Assistant is backup by responsibility, with no activation or handover mechanism. Representative appointments remain active until replaced, are not tied to academic-session end dates, and a student may hold a representative role for one department level only. A separate assignment record preserves each lecturer/student base identity while granting scoped extra capabilities.

When University Admin assigns a Dean, the Dean's lecturer identity enters the faculty pool through that same assignment. When a Dean assigns an HOD, the HOD's lecturer identity likewise enters the faculty pool through that assignment. In both cases the pool must point to the same account/person and carry the scoped title; the Dean's office must not create a second Lecturer account for the Dean or HOD. When either title is replaced, only the scoped leadership assignment ends; the lecturer account and faculty-pool membership remain, while course teaching assignments are handled separately. The Level Advisor assignment remains active until HOD replaces it, with no academic-session auto-expiry.

**Important qualifications:** Most of this conceptual model is inferred from code and checked-in SQL. The `CourseOfferingLecturerAssignment` relation is a target extension for the confirmed many-lecturer rule; current `course_offerings` data uses a single `lecturer_id` field and therefore does not represent that target cardinality. The `ClassStatusReport` history entity and latest-report pointer are target extensions required by the confirmed workflow; neither is implemented by the current one-row upsert. `Assignment` and `AssignmentSubmission` are target-only concepts: no assignment/submission routes or persistence were found in the inspected app. Proposed safe replacement persistence and lecturer-visible current-version-only behavior are documented in Sections 7.5 and the workflow review; retention/purge remains a technical detail. The repository does not contain one authoritative full schema snapshot. Some fields/cardinalities are simplified; inspect deployed schema and migrations before database changes. `lecturer_courses` is a legacy compatibility relation: code comments state `course_offerings` is the mobile source of truth while assignment writes synchronize both. Timetable can reference both legacy course/lecturer fields and course offerings. The class update migration enforces one row per `(timetable_id, update_date)` via a unique index.

The exact notifications schema and all core table DDL are not fully defined in the checked-in SQL set; the diagram distinguishes observed concepts from the proposed class-status history extension.

## 7. Role workflows and UML activity/sequence views

### UML activity view — delegated academic setup

```mermaid
flowchart TD
  U[University Admin] --> F[Create faculty]
  F --> A[Maintain Dean officer list and assign Dean]
  A --> D[Dean creates department]
  D --> H[Dean maintains HOD officer list and assigns HOD]
  A --> P[Same Dean lecturer identity enters faculty pool]
  P --> O[Dean office adds other faculty lecturers]
  H --> P2[Same HOD lecturer identity enters faculty pool with HOD title]
  H --> L[HOD creates department levels]
  L --> V[HOD assigns one Level Advisor lecturer per level, until replaced by HOD]
  O --> V
  V --> S[Advisor creates student UniFlow account and adds to assigned level]
  S --> R[Advisor appoints Class Rep and Assistant Class Rep]
  P --> C[Dean and other lecturers teach assigned courses across departments]
  H -. department-wide lecturer-assignment access .-> C
  V -. assigned-level lecturer-assignment access .-> C
  C --> S
```

This is confirmed product direction, not the current implemented path. University Admin maintains the Dean officer list and assigns exactly one active Dean per faculty, ending the previous Dean assignment on replacement, and sets/publishes the university-wide academic calendar including exam-week dates; that same Dean lecturer identity enters the faculty-wide pool with the Dean title as part of the assignment. When the Dean assigns exactly one active HOD per department, the same HOD lecturer identity enters the faculty pool with the HOD title; one lecturer may be HOD for only one department at a time; replacing an HOD ends the previous department leadership assignment while the prior HOD remains a Lecturer in the faculty pool; teaching assignments are managed separately. The Dean's office creates accounts for other lecturers only and does not create a duplicate account for the Dean. A Dean maintains the faculty HOD officer list, creates departments, assigns HODs, and creates accounts for other lecturers in the faculty-wide pool; lecturers may teach across departments. HOD creates levels, selects a lecturer from the faculty pool as each Level Advisor, owns department offerings/timetables, publishes course choices by level, and has department-wide access to lecturer teaching assignments; the Level Advisor has access to assignments within the assigned level. The Level Advisor creates student UniFlow accounts from supplied student information and appoints representatives. Students choose offerings from their level's published list, and only selected offerings become their enrollments. HOD chooses when selection opens; it closes automatically at the start of exam week on the University Admin-published university-wide academic calendar; if University Admin changes the exam-week date, the cutoff moves with it even after selection opens; selections are locked after the current cutoff. Minimum account information is owner-approved in [workflow-review.md](workflow-review.md); detailed schema mapping and deployment remain implementation work. Current code lets University Admin create/manage across the university; `canManageUniversity` has no faculty/department/level-scoped authorization, and the staff API accepts roles under university-level management. Do not treat the target delegation as an implemented security boundary.

**Account activation rule:** When the responsible administrator creates a Dean, HOD, Lecturer, or Student account, UniFlow emails a secure password-setup link. If delivery fails, the account remains created; the responsible administrator sees the failure and can retry sending the link without creating a duplicate account. Apply this same recovery rule to the University Admin provisioned when Uniflow Admin approves registration. This target rule is confirmed for staff/student accounts and agent-selected by parity for the approved university account. Current `/api/create-staff` instead creates a confirmed Auth user with an internal temporary password and then attempts a password-reset email. It reports `emailSent`; the lecturer/student creation UI communicates the send failure and offers retry. This existing path covers University Admin-created Lecturer/Student accounts only, not the delegated Dean, HOD, or Level Advisor flows.

### UML activity view — university onboarding

```mermaid
flowchart TD
  Start((Start)) --> EnterEmail[Enter email and request one-time code]
  EnterEmail --> SendCode[Send verification code]
  SendCode --> ContinueForm[Continue completing application while code arrives]
  ContinueForm --> EnterCode[Enter code and submit completed application]
  EnterCode --> Verify{Code valid, unused, unexpired, and bound to this email?}
  Verify -->|No| KeepForm[Keep entered form data; show verification error; allow retry or resend]
  KeepForm --> EnterCode
  Verify -->|Yes| Insert[Consume verification and insert pending registration]
  Insert --> Submitted[Application submitted once record is saved]
  Submitted --> AdminAlert[Notify Uniflow Admin of new registration]
  Submitted --> Receipt[Send separate application-received email]
  Receipt --> ReceiptSent{Receipt send request succeeded?}
  ReceiptSent -->|Yes| SubmittedNotice[Show application submitted]
  ReceiptSent -->|No| ReceiptFailed[Show submitted plus email failure; offer email-only retry]
  ReceiptFailed --> ReceiptRetry[Retry receipt for saved application; no duplicate submit or OTP]
  ReceiptRetry --> Receipt
  AdminAlert --> Review[Uniflow Admin reviews application]
  Review --> Decision{Approve?}
  Decision -->|Approve| Provision[Create university and admin access]
  Provision --> SetupEmail[Send password setup email]
  SetupEmail --> Approved((University ready for admin setup))
  Decision -->|Reject| RejectAuth{Authorized platform admin?}
  RejectAuth -->|No| Denied[Return authorization error]
  RejectAuth -->|Yes| Reject[Record rejection and send notice]
  Reject --> Rejected[Email rejection reason and reapply link]
  Rejected --> ApplicantReapplies((Applicant submits a new application))
```

The rejection authorization decision is shown as a required rule; the current reject API does not enforce it. **Confirmed registration verification and receipt:** the applicant can fill out the form while the one-time code is sent, but final submission must validate a valid, unused, unexpired code bound to the exact email being submitted. Failed verification preserves the form and creates no registration; successful verification is consumed and permits the pending registration insert. Send the Uniflow Admin alert only after that insert succeeds, then send a separate application-received email. If that receipt send fails, the saved application remains submitted; show the failure and offer an email-only retry without re-submitting or requesting another OTP. If the University Admin setup email fails, keep the approval and account, show the failure to Uniflow Admin, and retry only that email without reprovisioning. This target flow is not implemented in current code, which inserts first and then attempts an email; provider acceptance would not establish inbox delivery.

### UML activity view — class-status report by representative or lecturer

```mermaid
flowchart TD
  Start((Start)) --> Open[Open today's timetable]
  Open --> Select[Select a class slot]
  Select --> Authorized{Active Class Rep/Assistant appointment for cohort OR lecturer assigned to slot?}
  Authorized -->|No| Denied[Hide/deny status reporting; show class information only]
  Authorized -->|Yes| Choose[Choose status]
  Choose --> Existing{Report exists for slot/date?}
  Existing -->|No| Insert[Create daily status and append report history]
  Existing -->|Yes| Update[Append report history; latest saved report becomes current]
  Insert --> Result{Write succeeded?}
  Update --> Result
  Result -->|No| Error[Show error; existing report remains]
  Result -->|Yes| Refresh[Refresh local view / realtime subscribers]
  Error --> Retry{Retry?}
  Retry -->|Yes| Select
  Retry -->|No| End((End))
  Refresh --> End
  Denied --> End
```

Class Rep and Assistant Class Rep may report with equal permissions and are available at all times; Lecturers may also report. None requires a separate verification step. For a given timetable slot and class date, the latest successfully saved report from any authorized reporter is the current status, regardless of reporter role. Display the reporter and report time, and retain report history so later reports do not erase prior context. Ordinary students can view status and receive class information but cannot report or confirm status. Current student timetable cards expose disallowed status actions; lecturer cards expose an allowed report action. Checked-in SQL permits student report writes; deployed policy was not verified. The report write boundary must authorize either an active representative appointment with a cohort-to-slot match or a lecturer assignment to that slot, not merely a base student role or client-side route. The current upsert model does not retain the required report history; implementation must add that behavior. The legacy `is_verified` field must not introduce a separate approval gate; inspect whether it is compatibility-only or can be removed.

### 7.1 University application and provisioning

**Current implementation:** public form inserts a pending application, then attempts an application-received email; there is no pre-submit email verification. The target flow below requires one-time-code verification before the insert. Uniflow Admin can approve through an authenticated handler; the handler provisions an Auth user, university/profile/admin records, marks the registration approved, and attempts a password setup email. Rejection UI exists but its API is missing authorization and the UI ignores the HTTP result.

```mermaid
sequenceDiagram
  actor Rep as University representative
  participant Web as Public web form
  participant DB as Supabase database
  participant Verify as Email verification service
  participant Mail as Email provider
  actor SA as Uniflow Admin
  participant AdminUI as Admin portal
  participant API as Next.js API
  participant Auth as Supabase Auth

  Rep->>Web: Enter email; request one-time code
  Web->>Verify: Request code for email
  Verify->>Mail: Send verification code
  Mail-->>Rep: Verification code
  Note over Rep,Web: Applicant can continue filling the form while the code arrives
  Rep->>Web: Enter code and submit completed form
  Web->>Verify: Validate unused, unexpired code bound to exact email
  alt Verification invalid or expired
    Verify-->>Web: Reject verification
    Web-->>Rep: Preserve form; allow retry or resend
  else Verification valid
    Verify-->>Web: Consume code and confirm email
    Web->>DB: Insert registration(status=pending)
    DB-->>Web: Insert result
    DB->>AdminUI: Unread new-registration alert (intended; UI is placeholder)
    Web->>API: Request separate application-received email
    API->>Mail: Send receipt for saved application
    alt Receipt send fails
      Web-->>Rep: Application submitted; receipt email failed; offer email-only retry
      Rep->>Web: Retry receipt email
      Web->>API: Retry for saved application; no new registration or OTP
    else Receipt send succeeds
      Web-->>Rep: Application submitted; receipt sent
    end
  end
  SA->>AdminUI: Review application and choose outcome
  alt Approve
    AdminUI->>API: POST /api/approve-university
    API->>API: Verify Uniflow Admin session/role
    API->>DB: Read pending registration
    API->>Auth: Create auth user + recovery link
    API->>DB: Create university, profile, university_admin; update registration
    API->>Mail: Send password setup email
    API-->>AdminUI: Provisioning result / email status
  else Reject
    AdminUI->>API: POST /api/reject-university with reason
    Note over API: Must verify Uniflow Admin; current handler lacks this authorization check
    API->>DB: Mark registration rejected and store reason
    API->>Mail: Send reason and link to submit a new application
    API-->>AdminUI: Rejection result
  end
```

**Confirmed rejection outcome:** send the applicant the rejection reason and a link to submit a new application. **Gap:** the current rejection API lacks authorization and the UI ignores its response; secure the route and verify the result before it is a safe flow. Approval writes span Auth and multiple DB records; code uses compensating cleanup on some failures rather than one cross-service transaction. Production delivery and rollback behavior are unverified.

### 7.2 University administration and academic setup

```mermaid
sequenceDiagram
  actor UA as University Admin
  participant Browser as University portal
  participant Guard as Proxy / page auth
  participant API as Next.js API
  participant Direct as Supabase Data API
  participant DB as Postgres
  participant Mail as Email provider

  UA->>Browser: Open university subdomain
  Browser->>Guard: Request portal route
  Guard->>Guard: Check session, university_admin record, subdomain match
  Guard-->>Browser: Rewrite to internal /u route or unauthorized
  UA->>Browser: Create staff/student or import CSV
  Browser->>API: POST /api/create-staff per account
  API->>API: Verify admin for university_id
  API->>DB: Create Auth user and profile
  API->>Mail: Send password setup email (where implemented)
  UA->>Browser: Manage academic structure/courses/timetable/resources
  Browser->>Direct: Direct CRUD with user's session and scoped queries
  Direct->>DB: Apply RLS policies
  UA->>Browser: Import timetable CSV preview then commit
  Browser->>API: POST /api/timetable/import mode=preview/commit
  API->>API: Verify admin, validate CSV and references
  API->>DB: Upsert course/offerings/assignments/slots/enrollments
```

CSV staff creation is client-orchestrated in current code (sequential calls to create-staff), not one bulk API transaction. Timetable import has explicit preview/commit modes and optional auto-enrollment. Verify deployed schema and partial-commit behavior before promising all-or-nothing semantics.

**Confirmed target ownership differs from current code:** University Admin owns and publishes the university-wide academic calendar. HOD owns department course offerings and timetables, publishes course choices for each level, assigns one or more lecturers to each offering, and manages department-wide lecturer teaching assignments. The assigned Level Advisor shares teaching-assignment access within that level. Students added to a level choose which published offerings they take in the app; enrollment is created for selected courses only, not automatically for every offering at that level. HOD chooses when course selection opens. Students may add/drop until the window closes automatically at the start of exam week on the University Admin-published academic calendar, after which selections are locked. The current University Admin CRUD/import flow and importer auto-enrollment behavior are implementation evidence, not the target permission or enrollment rule.

### 7.3 Student and lecturer class-status workflow

**Confirmed product direction:** Class Reps and Assistant Class Reps may report with equal permissions and are available at all times; Lecturers may also report. No class-status report requires a separate verification step. Students view status and receive class information and can access materials, but cannot report or confirm status. Assignment submission is intended but unsupported in the inspected app. Platform notifications are part of the product. Current student status actions and student write policies conflict with the target. Production policy deployment was not checked.

```mermaid
sequenceDiagram
  actor Representative as Class Rep / Assistant Class Rep
  actor Lecturer
  participant App as UniFlow mobile app
  participant Auth as Supabase Auth
  participant DB as Supabase Data API + RLS
  participant RT as Supabase Realtime
  actor Student as Enrolled student

  Representative->>App: Sign in / restore session
  Lecturer->>App: Sign in / restore session
  App->>Auth: Validate credentials/session
  App->>DB: Load profile and role
  DB-->>App: Active profile and role/appointment
  App->>DB: Load today's timetable and class_updates
  App->>RT: Subscribe to class_updates/timetable changes
  Representative->>App: Choose status for today's timetable slot
  App->>DB: Submit representative report
  DB->>DB: Check active representative appointment, cohort, and timetable slot
  DB->>DB: Append report history and make latest saved report current
  Lecturer->>App: Choose status for assigned timetable slot
  App->>DB: Submit lecturer report
  DB->>DB: Check lecturer assignment; append report history and make latest saved report current
  DB-->>App: Return current status with reporter and report time, or error
  DB-->>RT: Change event
  RT-->>App: Refresh/report state
  Student->>App: View current class status and receive update
  App->>DB: Read current class status and reporter/time under student access policy
  App->>App: Provide course materials; assignment submission has no implemented route yet
```

**Known semantics and target intent:** status values in current screens include `ongoing`, `ended`, `canceled`, `delayed`, and `moved`. Current app code upserts by timetable slot and update date; `class_updates` stores optional message/new venue/new start time/delay and count/verification fields. Class Rep and Assistant Class Rep may report with equal permissions and always-on availability; Lecturers may also report. None require a separate verification step. For a given slot/date, the latest successfully saved report by any authorized reporter is the current status; show the reporter/time and retain earlier reports as history. Ordinary students can read status and receive information but cannot report or confirm. The current single-row-per-slot/day structure does not retain that history and does not by itself prove who reported or enforce representative/lecturer authorization. Remove student status-write and peer-confirm actions; authorize representative writes by active appointment plus cohort/slot scope, and lecturer writes by assigned slot. Inspect whether `is_verified` is compatibility-only or can be removed; it must not gate class-status reports. The current `upvotes` RPC is not part of the confirmed workflow and should be removed unless another authorized use is identified.

**RLS consistency gap:** `mobile_read_rls.sql` and `course_offerings_rls_clean.sql` both redefine helper functions and `upvote_class_update` with different eligibility logic. Final behavior depends on which SQL ran last. Checked-in policies express intent but do not prove the live policy set. Establish a single ordered migration history before relying on this path for security guarantees. The student upvote handler also applies an optimistic count and does not inspect the RPC error result, so the displayed count can be temporarily wrong when authorization or connectivity fails.

### 7.4 Courses, resources, notifications, account

- Student and lecturer course lists query course/offering/assignment/enrollment data directly through Supabase under RLS. Course details are opened in-app.
- Students browse/filter and download resources. Any lecturer assigned to the specific course offering may manage its materials. Students can access materials only when enrolled in that offering; level membership alone is insufficient. Student-only deletion retains a lecturer recovery path; lecturers restore to review first and restore student access separately. Permanent deletion removes user access immediately and queues the object for physical deletion with retries; provider backup retention is an operations constraint, not a lecturer recovery path. Lecturers upload files to Storage and create resource metadata in current code. Web Admin can manage resources in the current implementation, but that does not establish target student or lecturer authorization.
- Mobile notifications load user notifications, subscribe to realtime inserts, and expose read/mark-all-read actions. University Admin notifications are data-backed. Platform notifications are confirmed as in product scope, but Uniflow Admin currently sees a static empty-state placeholder (implementation gap).
- Profile screens expose password change and sign-out. App forgot-password calls a public password-reset API that returns a generic response for unknown/disallowed accounts.

These flows are implemented across client screens; there is no central backend service layer for them.

### 7.5 Assignment workflow (target; no assignment routes found in current app)

HOD assigns one or more lecturers to each course offering. Any lecturer assigned to an offering can create and manage its assignments. They may save drafts that remain visible to assigned lecturers only; drafts are hidden from students and produce no student notifications until publication. Only the lecturer who created a draft may discard it. Any assigned lecturer may edit a published assignment's instructions or deadline. Enrolled students receive an in-app notification when either value actually changes. Before the first student submission, the deadline may be moved earlier or later. Once at least one submission exists, the deadline can only be extended, protecting existing on-time submissions from being made late retroactively. Any assigned lecturer may withdraw a published assignment: it is removed from students' active assignment work, enrolled students receive an in-app notification, new submissions and replacements stop, and existing submissions remain available to lecturers. Students retain read-only access to their own already-submitted work. Any assigned lecturer may restore the assignment to student active work; enrolled students receive an in-app notification. Restoration keeps the current deadline. If that deadline has passed, submissions remain closed until an assigned lecturer extends it; the extension triggers the usual student alert. Submission settings (response mode, accepted formats, file-count limit, and late-submission setting) may be edited before the first student submission and are locked after a submission exists; notify enrolled students in-app when a saved setting changes while editable. The lecturer sets the deadline, chooses one response mode (file upload or text response), and chooses whether late submissions are allowed; that option defaults to off. For file-response assignments, the lecturer chooses among supported PDF and Word document formats (`.pdf`, `.doc`, `.docx`) and whether each student may upload one file or multiple files; when multiple files are allowed, the lecturer sets the maximum count. UniFlow enforces a global maximum size per file; the agent-selected initial default is a configurable 25 MiB cap, subject to storage/provider validation before implementation. Deadline entry, display, and evaluation use Nigerian Time (Africa/Lagos), with timestamps stored in UTC. Publishing targets only students enrolled in the offering. Students can replace a submission until the deadline. After the deadline, a student with no prior submission may submit late only if late work is enabled, and that submission is marked late. A student who submitted by the deadline cannot replace it after the original deadline, even when late submissions are enabled. Grading and feedback are out of scope; in-app course tests are future work.

```mermaid
flowchart TD
  HOD[HOD assigns lecturers to offering] --> Lecturer[Assigned lecturer creates assignment]
  Lecturer --> Configure[Choose deadline, text or file, late submissions default off]
  Configure --> Draft[Save as draft; assigned lecturers only]
  Draft --> Revise[Assigned lecturer revises draft]
  Revise --> Publish[Publish assignment]
  Configure --> Publish
  Publish --> Audience[Notify enrolled students for this offering]
  Audience --> Edit{Assigned lecturer edits instructions or deadline?}
  Edit -->|Instructions changed| EditAlert[Notify enrolled students in-app]
  Edit -->|Deadline changed| DeadlineRule{Any submission exists?}
  DeadlineRule -->|No| MoveEither[Deadline may move earlier or later]
  DeadlineRule -->|Yes| ExtendOnly[Allow extension only]
  MoveEither --> EditAlert
  ExtendOnly --> EditAlert
  EditAlert --> Submit
  Edit -->|No| Submit
  Audience --> Withdraw{Assigned lecturer withdraws?}
  Withdraw -->|Yes| Withdrawn[Hide from students active work; notify enrolled students]
  Withdrawn --> Preserved[Stop new submissions/replacements; preserve submissions for lecturers]
  Preserved --> StudentArchive[Students can view own prior submissions read-only]
  Preserved --> Restore[Assigned lecturer restores; notify enrolled students]
  Restore --> RestoreDeadline[Keep current deadline; if expired, remain closed until extended]
  Withdraw -->|No| Submit
  Submit -->|Before deadline| Current[Save current submission]
  Current -->|Before deadline| Replace[Student may replace submission]
  Replace --> Current
  Submit -->|After deadline; prior on-time submission exists| Closed[Reject replacement]
  Submit -->|After deadline; no prior submission| Late{Late submissions enabled?}
  Late -->|No| Closed
  Late -->|Yes| LateSave[Accept first submission and mark late]
  Current --> Threshold[At each 50-submission threshold, notify assignment creator]
  LateSave --> Threshold
```

Threshold notifications are sent when 50, 100, 150, and subsequent distinct students have submitted to an assignment. A student's replacement does not increase the count. Only the lecturer who created the assignment receives these threshold alerts; other assigned lecturers retain assignment management access. A replacement becomes the student's current submission, and lecturers see only that latest version. Proposed implementation: upload replacement files before switching the current submission, then clean superseded objects asynchronously; do not expose version history. Published assignments use withdraw/restore rather than lecturer permanent deletion; define backend retention and eventual purge separately. The current implementation has no assignment/submission routes, persistence, or notifications.

## 8. API and backend route catalog

All paths below are implemented under `uniflow-web/src/app/api`. Auth claims refer to explicit checks in the handler, not just page/proxy guards. Direct Supabase calls are listed separately.

| Method + path                             | Purpose                                    | Current auth evidence                                            | Main effects / notes                                                                          |
| ----------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `POST /api/approve-university`            | Provision approved applicant               | Explicit Uniflow Admin role check                                | Creates Auth user, university/profile/admin records; updates registration; sends setup email. |
| `POST /api/reject-university`             | Reject application                         | **Missing**                                                      | Service-role update and email; no handler auth/role check.                                    |
| `POST /api/auth/verify-portal`            | Verify portal access                       | Authenticated session/JWT and requested portal checks            | Returns allowed role or 401/403.                                                              |
| `GET /api/course-offerings`               | Read offerings                             | `canManageUniversity(university_id)`                             | Filter by university/department/session/semester.                                             |
| `POST/PATCH/DELETE /api/courses`          | Create/activate/deactivate/delete course   | `requireUniversityAdmin(university_id)`                          | Delete manually removes related rows then course; multi-step, not shown atomic.               |
| `POST /api/create-staff`                  | Create auth account/profile                | `canManageUniversity(university_id)`                             | Used for individual and per-row CSV creation.                                                 |
| `GET/POST /api/lecturer-courses`          | Read/change lecturer-course assignments    | `requireUniversityAdmin(university_id)`                          | Synchronizes offerings and legacy assignments.                                                |
| `POST /api/enrollments/auto`              | Auto-enroll department                     | `canManageUniversity(university_id)`                             | Uses current/overridden academic session and semester.                                        |
| `GET/PATCH/DELETE /api/staff`             | List/count/update/delete staff or students | `requireUniversityAdmin` using requested/record tenant           | Service-role access after check; scoped to profile university.                                |
| `POST /api/timetable/import`              | Preview/commit combined CSV                | `requireUniversityAdmin(university_id)` plus rate limit          | May create courses, offerings, assignments, timetable and enrollment rows.                    |
| `POST /api/reset-password`                | Admin-triggered password reset             | Uniflow Admin or admin for target profile's university           | Sends reset link with portal-aware redirect.                                                  |
| `POST /api/public/request-password-reset` | Self-service password reset                | Public by design; generic success for unknown/disallowed account | Looks up profile then asks Supabase Auth to send reset email.                                 |
| `POST /api/send-registration-email`       | Application-received confirmation (not approval) | Public; basic input/length checks; no route auth            | Email side effect; rate limiting not evident in handler.                                      |

This catalog is a source-code inventory, not an endorsement of every current contract. For new or changed APIs, verify validation, tenant scoping, RLS, status/error behavior, rate limits, partial-failure semantics, and idempotency.

### Direct Supabase surfaces

- Mobile Auth, profile/timetable/course/enrollment/class-update/resource/notification queries and writes, Storage upload/download, and RPC calls.
- Web browser Supabase CRUD for parts of faculties, departments, courses, timetable, resources, notifications, profile/settings, registrations, and dashboards.
- Web server-side Supabase reads for server-rendered pages and layouts.

For direct calls, Supabase RLS and Storage policies are the enforcement boundary. Client-side checks, hidden controls, subdomain rewrites, and URL parameters are not sufficient authorization.

## 9. Authorization model and known gaps

### Intended access rules

| Operation                                     | Intended caller                                                                     | Required boundary                                                                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Public application submission                 | Anonymous representative                                                            | Validate fields and exact-email OTP; consume valid verification once; create only pending registration; abuse protection.              |
| Application approval/rejection                | Uniflow Admin                                                                       | Authenticated platform-admin role; only application/provisioning operations.                                                           |
| University configuration                      | University Admin for matching tenant; platform admin only where explicitly intended | Verify role and tenant on every privileged handler; RLS for direct CRUD.                                                               |
| Descendant academic information               | An authenticated ancestor role within its university hierarchy                    | Read-only through inherited access; deny descendant mutation except explicit shared HOD/Level Advisor teaching-assignment edits.        |
| Faculty administration                        | Dean for assigned faculty                                                         | Scope faculty and descendant department writes; provision HOD access only through authorized Dean/parent role. Not implemented.       |
| Faculty lecturer administration               | Dean for assigned faculty; University Admin when assigning a Dean                | Dean manages other lecturer accounts in the faculty-wide pool; assigning a Dean also adds that same lecturer identity to the pool with the Dean title, without creating a duplicate. Lecturers may teach across departments. Not implemented. |
| Department administration                     | HOD for assigned department                                                       | Create levels, select Level Advisors from faculty lecturer pool, and scope department writes. Not implemented.                         |
| Course offerings and timetables               | HOD for assigned department                                                       | Create/manage department offerings and timetables; publish offered courses to levels. Not implemented under the target delegated scope. |
| Lecturer teaching assignment                  | HOD department-wide; Level Advisor within assigned level                           | Both can manage assignments in their respective scopes; enforce scope at API/RLS boundary. Not implemented.                            |
| Course material management and access         | Lecturer assigned to the course offering; students enrolled in that offering       | Any assigned lecturer may manage materials; students may access them only through enrollment in that offering. Enforce both rules at API/RLS and Storage boundaries. Support student-only deletion, lecturer review restore, separate student restore, and permanent deletion for both roles; specify physical file deletion and retention before implementation. |
| Assignment publishing and submission          | Lecturer assigned to the course offering; students enrolled in that offering       | Any assigned lecturer may create/manage assignments; only enrolled students are recipients and may submit. Enforce offering membership, accepted response type, deadline, late policy, and per-assignment submission threshold events; deliver threshold alerts only to the assignment creator. |
| Level administration                          | Level Advisor lecturer assigned by HOD to one department level                    | Create student UniFlow accounts from supplied information, add students to that level, and appoint its Class Rep and Assistant Class Rep; reject cross-level writes. Not implemented. |
| Student course selection/enrollment           | Active student assigned to a level                                                 | List only offerings published for the student's level; create enrollment only when selected by that student. Not implemented as target. |
| Student timetable/course/resource access      | Active student                                                                      | Same university and selected/enrolled offerings; RLS.                                                                                   |
| Student class status access                   | Active enrolled student                                                             | Read class status and receive updates; no report or confirmation permissions. RLS must be read-only for this workflow.                 |
| Class Rep / Assistant Class Rep status report | Student appointed to a department level                                             | Confirmed; both have equal report permissions and are available at all times. Enforce department-level and timetable scope; appointments continue until replaced. |
| Lecturer timetable/class/resource access      | Active lecturer with assignment                                                     | Read assigned timetable and class updates; may report status for assigned slots without a separate verification step; may manage materials for offerings they are assigned to. |
| Scoped lecturer administration                 | Dean for faculty; HOD for department; Level Advisor for assigned department level    | Lecturer identity plus scoped title/assignment; implement web routes and API authorization. Current code has no such scoped boundaries. |
| File operations                               | Authenticated user with owner/course/tenant access                                  | Storage policies plus metadata authorization.                                                                                          |

### Findings to resolve before relying on backend guarantees

1. **Unauthenticated rejection API:** `/api/reject-university` accepts a POST containing a registration ID and reason, then uses the service-role client to read/update the registration and send a rejection email. It does not call `getSession`, `isSuperAdmin`, or an equivalent authorization helper. `proxy.ts` explicitly passes `/api/*` through before checking login or host roles. If deployed as written, a caller does not need to sign in to reach this handler; a caller who can supply a registration ID could attempt to reject it. Production exposure was not tested. By comparison, `/api/approve-university` checks `isSuperAdmin()` before privileged work. The reject handler also ignores database write errors and the UI ignores the HTTP response. Add a Uniflow Admin authorization check and validate/check the mutation result before treating rejection as safe.
2. **Overlapping SQL scripts:** there is no canonical ordered migration directory in the examined app repo; separate SQL files replace the same RLS helpers and RPC with different definitions. Add a single migration history and reconcile policies before changing backend behavior.
3. **Status reporting permissions conflict with product intent:** current student UI exposes report actions, and checked-in SQL allows student writes, but only active Class Rep/Assistant Class Rep appointments and lecturers assigned to the slot may report. Remove ordinary-student status write actions and policies; retain lecturer writes only for assigned slots. Deployed policy remains unverified.
4. **Status update history and attribution:** the latest successfully saved report by any authorized Lecturer, Class Rep, or Assistant Class Rep for a slot/date becomes current, with reporter/time displayed and earlier reports retained as history. No separate verification step is allowed. Current upsert behavior overwrites the single row; implement the agreed history and inspect the legacy verification field/consumers so it does not gate publication.
5. **Legacy confirmations:** current student UI/RPC supports peer confirmation, but no such student workflow is approved. Remove it from the student app and restrict or remove the RPC unless another authorized use is defined.
6. **Scoped lecturer titles are not implemented:** Dean, HOD, and Level Advisor are lecturers with extra assigned scopes. Current app routes Dean/HOD into lecturer mobile experience, which matches their lecturer identity; web authorization only admits University Admin. Add faculty, department, and level scopes at API/RLS boundaries.
7. **Faculty lecturer pool, department levels, advisors, student accounts, and representative appointments do not exist in the target form:** Dean's office creates other faculty-wide Lecturer accounts; the Dean's lecturer account is already included when University Admin assigns the Dean; lecturers may teach across departments. HOD creates levels and selects one Level Advisor per level from that pool; the Advisor creates student accounts from supplied information, adds students, and appoints one Class Rep and Assistant Class Rep for that level. Enforce scope and uniqueness. Appointments continue until replaced, are not tied to academic-session end dates, and a student may hold a representative role for one level only.
8. **Course material ownership and access are narrower than current code:** the target department assigns one or more lecturers to each course offering; any assigned lecturer may manage its materials, and only enrolled students may access them. The conceptual model therefore needs a lecturer/offering assignment relation and offering-scoped resource records. Current `course_offerings` stores a single `lecturer_id`, and resources are linked by `course_id`, not a specific offering. Enforce access across resource metadata and Storage objects. Student-only deletion preserves lecturer recovery; lecturers restore to review before separately restoring student access. Permanent deletion removes access for both roles. Physical object deletion and retention still need specification. Current broad resource management is implementation evidence, not the approved target rule.
9. **Platform notifications are confirmed product scope but incomplete:** Uniflow Admin currently has a placeholder page. All product notification events, lecturer submission thresholds, and read/unread state are confirmed in Review Question 8 and [workflow-review.md](workflow-review.md); implement the agreed events and creation sources.
10. **Registration email verification:** no pre-submit OTP flow is implemented. Agent-selected initial settings are a six-digit code, 10-minute expiry, single-use binding to the normalized email and application flow, maximum five verification attempts per code, 60-second resend cooldown, and server-side rate limits by email and source IP. Validate these values against the selected provider/security design. Verify and consume the code atomically with creation of one pending registration; invalid/expired codes block creation, and submit retries must not duplicate a registration.
11. **Partial writes:** approval, course deletion, staff CSV creation, and timetable imports span multiple systems/rows. Define retry/idempotency and partial-failure behavior before promising atomic outcomes.
12. **Registration email messaging:** implement the separate post-submit receipt after a saved application. A send failure must leave the application submitted and allow retrying only that receipt without creating a duplicate registration or requesting another OTP.
13. **Staff/student account activation:** use a secure password-setup link for accounts created by University Admin (Dean), Dean (HOD and other Lecturer), or Level Advisor (Student); retain the created account/profile when delivery fails, show the responsible administrator the failure, and allow retry without duplicate account creation. The current staff route uses a bootstrap password plus password-reset email and does not implement all target creators/scopes.
14. **Scoped lecturer-title and HOD cardinality:** a lecturer may have only one active special assignment among Dean, HOD, and Level Advisor; one lecturer may be HOD for only one department, and each department has one active HOD. Replacing a Dean/HOD/Advisor assignment revokes that scoped authority but preserves the lecturer identity and faculty-pool membership; teaching assignments are administered separately. Enforce the one-active-title rule across all scoped assignment types, not only within each table.
15. **Production evidence:** checked-in SQL/policies do not prove deployed state; do not describe production authorization/schema as verified without a live check.
## 10. Domain lifecycle/state views

### University registration lifecycle (target; current code inserts before email)

```mermaid
stateDiagram-v2
  [*] --> EmailVerificationPending: applicant requests email code
  EmailVerificationPending --> EmailVerified: valid unused code for exact email
  EmailVerificationPending --> EmailVerificationPending: invalid/expired code; preserve form and retry
  EmailVerified --> Pending: consume code and insert registration
  Pending --> Approved: Uniflow Admin approval
  Pending --> Rejected: Uniflow Admin rejection
  Rejected --> Pending: reapply creates another registration [not automated transition]
  Approved --> [*]
  Rejected --> [*]
```

The first three states are represented in dashboard/query code. Reapplication is a new form submission, not evidence of changing a rejected record to pending.

### Course material visibility and removal (target; not implemented)

```mermaid
stateDiagram-v2
  [*] --> StudentVisible: assigned lecturer publishes to offering
  StudentVisible --> LecturerArchive: delete for students only
  StudentVisible --> PermanentlyRemoved: delete permanently
  LecturerArchive --> LecturerReview: restore for lecturers
  LecturerReview --> StudentVisible: restore for students
  LecturerArchive --> PermanentlyRemoved: delete permanently
  LecturerReview --> PermanentlyRemoved: delete permanently
  PermanentlyRemoved --> [*]
```

Any lecturer assigned to the offering may manage its materials. `LecturerArchive` removes student access while retaining a lecturer recovery path. Restoring moves the item to `LecturerReview`, which remains hidden from students; `Restore for students` is a separate publication action. `PermanentlyRemoved` is inaccessible to students and lecturers. Permanent removal immediately removes user access; the storage object is queued for deletion with retries. Backup retention follows the configured provider retention window and is not part of the lecturer recovery workflow.

### Class report history (target semantics confirmed; current implementation overwrites one row)

```mermaid
stateDiagram-v2
  [*] --> SavedReport: authorized Lecturer or appointed representative submits status
  SavedReport --> Current: newest successful save for this slot/date
  Current --> Superseded: a later authorized report is saved
```

The UI status (`ongoing`, `ended`, `canceled`, `delayed`, `moved`) is an attribute, not a lifecycle state. No separate verification state is part of the confirmed class-status workflow. The newest successfully committed report for a slot/date is current; serialize report insertion/current-pointer updates so concurrent submissions have one deterministic winner. The code exposes `is_verified`; its legacy purpose and consumers need inspection, and it must not gate these reports.

## 11. Future API/change workflow

Before creating or changing backend/API behavior:

1. Read this document and identify the actor, route, domain objects, tenant boundary, and expected state changes.
2. Confirm whether behavior is **Intended** or **Unresolved**. Resolve product workflow first; do not use an API to silently decide product policy.
3. Specify the API contract and direct-Supabase/RLS choice here before implementation.
4. Inspect actual deployed schema/migration state when available; repository SQL may be stale or conflicting.
5. Implement input validation, authentication, authorization, tenant scoping, safe service-role use, error/partial-failure handling, and idempotency as applicable.
6. **Class-status checklist:** remove report and peer-confirm controls from ordinary Student experiences; retain report controls for Class Rep/Assistant Class Rep and Lecturer; authorize representative writes against active appointment + cohort + timetable slot and lecturer writes against assigned timetable slots in RLS/server boundary; ensure no separate verification gate is applied; verify student status access is read-only; inspect legacy `is_verified` and align/remove `upvote_class_update` policies/RPC; add access-control checks for ordinary student, appointed rep, lecturer, and cross-cohort cases.
7. Add/update focused tests for authorization, tenant isolation, normal result, and failure paths. Apply migration/security checks where relevant.
8. Update diagrams, route catalog, data model, evidence labels, and known gaps in the same change. Record what was actually verified.

Do not claim implementation conforms merely because this document names a desired rule; code and deployed policy must be checked.

## 12. Implementation evidence index

These files are the primary repository evidence inspected for this draft. Verify surrounding code and current callers before changing behavior.

| Area                                      | Primary source files                                                                                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web host routing / tenant guard           | `uniflow-web/src/proxy.ts`; `uniflow-web/src/lib/subdomain.ts`; `uniflow-web/src/lib/auth.ts`                                                                                                                |
| Web authentication and privileged clients | `uniflow-web/src/lib/supabase-server.ts`; `uniflow-web/src/lib/supabase-admin.ts`; `uniflow-web/src/lib/api-auth.ts`                                                                                         |
| Public application and platform review    | `uniflow-web/src/app/register/page.tsx`; `uniflow-web/src/app/dashboard/registrations/page.tsx`; API route handlers under `uniflow-web/src/app/api/`                                                         |
| University Admin pages                    | `uniflow-web/src/app/(university)/u/`                                                                                                                                                                        |
| Mobile session/role routing               | `uniflow-app/store/useAuthStore.ts`; `uniflow-app/app/_layout.tsx`; `uniflow-app/lib/role-access.ts`                                                                                                         |
| Student class report/confirmation         | `uniflow-app/app/(student)/timetable.tsx`; `uniflow-app/app/(student)/index.tsx`                                                                                                                             |
| Lecturer timetable/status UI              | `uniflow-app/app/(lecturer)/timetable.tsx`                                                                                                                                                                   |
| Timetable queries and realtime            | `uniflow-app/lib/timetable-query.ts`; student/lecturer home and timetable route files                                                                                                                        |
| SQL evidence for reports and enrollment   | `uniflow-app/supabase/class_updates_migration.sql`; `uniflow-app/supabase/mobile_read_rls.sql`; `uniflow-app/supabase/course_offerings_rls_clean.sql`; `uniflow-app/supabase/course_offerings_migration.sql` |
| Other checked-in database policies        | `uniflow-app/supabase/*.sql`                                                                                                                                                                                 |

## 13. Product review status and implementation follow-ups

### Product rules now recorded

- The hierarchy and delegation chain, inherited read-only visibility, and scoped write exceptions are recorded in Sections 2–3. University Admin publishes the university-wide calendar and exam-week dates; HOD owns department offerings and timetables and chooses when course selection opens; students choose courses published for their level and enroll only in selected offerings, with the selection window closing automatically at the start of exam week on the University Admin-published calendar; HOD and the assigned Level Advisor share teaching-assignment access at department and level scope respectively.
- Class Rep and Assistant Class Rep appointments remain until replaced, are scoped to one level per student, and grant equal status-report permissions. Ordinary students cannot report or confirm status; Lecturers can report without separate verification.
- Assignments target enrolled students in a course offering. The Lecturer chooses file upload or text response per assignment. Students can resubmit until the original deadline; late submissions are off by default and, if enabled, are accepted and marked late. Grading/feedback is out of scope for now; course tests are future work.
- Notification event rules, role scopes, 50-submission lecturer batching, and read/unread-only state are recorded in [workflow-review.md](workflow-review.md).
- Uniflow Admin receives a notification for each new registration; rejected applicants receive the reason and a link to submit a new application.
- The applicant can complete the registration form while the OTP arrives; final submission requires a valid, unused code bound to the exact submitted email. Invalid or expired codes preserve the form and block creation. After a successful pending-registration insert, send the Uniflow Admin alert and a separate application-received email. If the receipt fails, the application stays submitted and only the receipt is retried.

### Product decision status

Use [workflow-review.md](workflow-review.md) for the owner-approved product framing, first-release goals, minimum account information, consolidated journeys, draft acceptance criteria AC-01 through AC-10, feature requirements FR-01 through FR-18, draft acceptance scenarios, and the proposed data-handling baseline. Acceptance scenarios are not executed tests. Retention values and privacy-request service targets remain proposals pending institutional/legal review; implementation/runtime verification remains separate.

### Product data requirements

- Minimum profile information is owner-approved: full display name and email for account setup; lecturer identities belong to the faculty pool; students require department/level; leadership and representative powers come from scoped assignments. Staff identifiers and phone numbers are optional; a student/matriculation identifier may be added after account creation when the university issues it. Do not collect sensitive profile fields without a defined product need. See [workflow-review.md](workflow-review.md). Detailed schema mapping remains implementation design work. The data-handling policy is drafted in workflow-review.md; per-class retention periods, request handling, and privacy-owner validation remain before production.

### Implementation follow-ups (not product-policy questions)

- Inspect the existing `is_verified` field and consumers; no class-status reporter role requires a separate verification step.
- Implement and verify detailed role/field permissions against the confirmed hierarchy, inherited read-only access, and HOD/Level Advisor shared teaching-assignment edit access.
- Remove ordinary student report/confirmation capability in the eventual implementation; retain reporting for appointed representatives and Lecturers.

These implementation follow-ups do not change the confirmed product workflow. This remains the canonical backend reference, with target behavior distinguished from repository and production evidence until implementation and deployment are verified.

Until reviewed, this document is the canonical **draft reference** for backend work: it exposes current evidence and unresolved decisions, and must be updated as decisions and implementation become verified.
