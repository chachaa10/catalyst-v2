# Web data and form inventory

This is the ownership map for [#49](https://github.com/chachaa10/catalyst-v2/issues/49). It includes the [Holiday slice](../apps/web/src/routes/admin/holidays) from #50. An owner handles authorization, validation, and outcome. A listed policy describes current behavior unless marked as a follow-up.

## Page loads and actions

For each path below, the corresponding `+page.server.ts` owns the read and any named actions. Each load uses request scope. Do not reuse authenticated results across actors or share them through an HTTP cache. URL filters, tabs, and pagination are part of the requested view. A filter is a read, not a write.

For paths in the Actions column, SvelteKit actions own mutations and server validation. The adjacent page or its form component owns progressively enhanced UI. Keep existing native, Superforms, and multipart contracts until the assigned migration. Do not cache writes. Existing actions use a redirect, route refresh, or an action result to update the caller. Do not expand refresh scope. Where coverage is missing, measure and document the narrower result policy in the migration issue.

| Group | Request-only loads without an action | Request-only loads with actions |
| --- | --- | --- |
| Admin | `/admin/archive`, `/admin/audit`, `/admin/companies`, `/admin/memberships`, `/admin/placements`, `/admin/reports`, `/admin/sections`, `/admin/terms`, `/admin/verification` | `/admin`, `/admin/companies/[id]`, `/admin/courses`, `/admin/data-requests`, `/admin/holidays`, `/admin/permissions`, `/admin/placements/[id]`, `/admin/section-courses`, `/admin/section-courses/[id]`, `/admin/section-courses/new`, `/admin/sections/[id]`, `/admin/sections/new`, `/admin/staff`, `/admin/staff/invite`, `/admin/students`, `/admin/students/[id]`, `/admin/students/import`, `/admin/students/new`, `/admin/terms/[id]`, `/admin/terms/new`, `/admin/verification/[id]` |
| Adviser | `/adviser/placements`, `/adviser/reviews`, `/adviser/sections`, `/adviser/war` | `/adviser`, `/adviser/announcements`, `/adviser/folders/[id]`, `/adviser/placements/[id]`, `/adviser/programs`, `/adviser/templates`, `/adviser/war/[id]` |
| Auditor | `/auditor`, `/auditor/queue` | `/auditor/queue/[id]` |
| Employer | `/employer/applications`, `/employer/placements` | `/employer`, `/employer/applications/[id]`, `/employer/company`, `/employer/postings`, `/employer/postings/[id]` |
| Student | `/student/applications`, `/student/postings`, `/student/templates`, `/student/war`, `/student/war/[id]/print` | `/student`, `/student/applications/[id]`, `/student/data-requests`, `/student/journal`, `/student/placement`, `/student/postings/[id]`, `/student/records`, `/student/war/[id]`, `/student/war/new`, `/student/war/upload` |
| Public and shared | `/`, `/dashboard`, `/privacy` | `/terms-and-conditions` |

The [root layout](../apps/web/src/routes/+layout.server.ts) owns session and actor resolution. The five role layouts own role admission and workspace metadata. These reads must stay request-scoped. Public policy text comes from the route and its configuration. The Terms acceptance action is session-bound, does not cache acknowledgments, and redirects to the authorized destination.

## Interactive and shared UI

| Surface | Owner and policy |
| --- | --- |
| Holidays add, remove, undo and restore | TanStack Form owns add and remove inputs. Undo calls the same action transport. All writes use SvelteKit actions. Apply a speculative row change, serialize same-term UI writes, and reconcile with the returned row. An actual change invalidates exactly the active calendar key. Failure restores the snapshot. An identical date and name returns unchanged without a new audit row or refetch. Native POST renders server feedback and fresh HTML. |
| Holiday list, row summaries and school-day count | SvelteKit seeds first render. Query owns interactive refreshes keyed by user, role, assignment and active term. Fresh for 60 seconds, retained for 5 minutes when inactive. No second GET on mount while fresh. Invalidation refreshes only the calendar. There is no separate holiday detail route. The school-day count updates after the authoritative refresh. |
| Public sign-in and employer sign-up, `/login` | [Shared auth forms](../apps/web/src/lib/auth/forms.ts) and sign-in/sign-up components own client feedback. The login, signup and resend verification handlers own validation, throttles and write outcomes. No client response cache. |
| `/forgot-password`, `/reset-password` | Route forms and Better Auth own request and password reset outcomes. Never cache password or token operations. |
| Shared header, role shell, user menu and dashboard | Better Auth owns session observation and sign-out. Session reads and credentials are private and not reused across identities. The root Query scope is discarded when the server actor or assignment changes. |
| Shared notice card | The calling role page owns the acknowledgment action and refresh. Feedback and shared controls do not own data caches. |
| `/admin/settings/profile`, `/admin/settings/security` | Route components own forms. Better Auth owns profile changes, credentials, and session outcomes. Private, no Query cache. |
| `/ai` | Chat UI owns transient messages and submits to `/api/ai`. The API owns streaming and integrations. Do not persist replies or cache requests across sessions. |

## HTTP, services and jobs

| Surface | Owner and policy |
| --- | --- |
| `/admin/holidays/calendar` | Holiday reader rechecks role, assignment, term and read permission on every GET. Private `no-store`. The client Query entry is the only interactive cache. |
| `/admin/reports/export` | Reporting owns an authorized per-request export. No shared cache for report data. |
| `/{adviser,employer,student}/files/[documentId]`, `/auditor/queue/[id]/evidence/[documentId]`, `/student/templates/file/[kind]` | Route checks access per request. Documents and storage own retrieval. Do not share protected bytes or signed access across sessions. |
| `/api/login`, `/api/signup/employer`, `/api/resend-verification`, Better Auth handler | Auth services own credentials, verification, throttling, and session operations. Never cache credential outcomes. |
| `/api/neon/{ai,auth,functions,health,realtime,storage}` | Each handler owns its external request and response contract. Keep token checks, signed URLs, writes, and health reads request-scoped while consumer usage is reviewed. |
| `/rpc/[...rest]`, including OpenAPI dispatch | Core transport owns exposed procedures. Evaluate every deployed consumer before retirement. Private reads and write outcomes stay request-scoped. |
| Core academics, applications, audit, documents, identity, internships, notifications, organizations, placements, reporting, students and verification | Each facade owns its reads and commands. Use request or job scope for authorization, state checks, and business reads. Persistence owns transaction and audit consistency. Do not use UI query caches in core. |
| DB and auth packages | The DB factory owns the connection pool, not a result cache. Better Auth owns session persistence, revocation and verification. The live request or transaction owns data freshness. |
| Notifications, mail and logging | The originating command owns any durable outbox or audit outcome. The notification attempt owns delivery and retry state. Structured logs do not refresh an app cache. |
| Seed, migrate, test, benchmark and deployment scripts | Read only the designated environment. Treat a run as the scope. Never share test DB state with app or deployment data. Run write benchmarks against disposable fixtures only. |

The grouped policy covers routes that #50 does not migrate. The downstream slices still need to name targeted freshness and outcome behavior for their individual actions, verify cache headers where relevant, and confirm deployed consumers. No route outside Holidays changes behavior in this slice.
