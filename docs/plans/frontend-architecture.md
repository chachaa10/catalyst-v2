# Frontend architecture plan

Status: Phases 1-5 complete. Final cleanup and verification completed 31 December 2026.

| Phase | Status | Deliverable |
| --- | --- | --- |
| 1. Audit | Completed | Static audit of shells, layouts, shared components, tokens, navigation and feature modules |
| 2. Architecture plan | Approved | Target structure, component contracts and migration slices |
| 3. Foundation | Completed | Root providers, shared component folder, shell extraction, navigation model and role shells |
| 4. Migration | Completed | Student, Admin, Company Representative, OJT Adviser and Company Auditor shared UI migration |
| 5. Validation | Completed | Static checks, unit and component tests, role e2e specs and remaining manual review gaps |

## Scope and sources

The audit covers `apps/web/src`. It also checks the approved role scope in the plans and gap trackers.

Sources used:

- [Project status](../../PROJECT_STATUS.md) and the [implementation checklist](../../IMPLEMENTATION_CHECKLIST.md).
- [System overview](../specification/SYSTEM_OVERVIEW.md), [decision register](../specification/DECISION_REGISTER.md) and [ADR 0002](../adr/0002-six-layer-slices.md).
- [ADR 0003](../adr/0003-design-system.md). Its rules are binding. The project uses shadcn-svelte primitives from `lib/components/ui/` and the Hugeicons library.
- The five role plans, work breakdowns and open-gap trackers under `docs/plans/`.
- `apps/web/src/routes`, `apps/web/src/lib`, `apps/web/src/app.css` and `apps/web/test/e2e`.

Role names in this document follow the product baseline. The task labels "Employer" maps to **Company Representative**. "Auditor" maps to **Company Auditor**. "Adviser" maps to **OJT Adviser**.

The historical inventory in [Project status](../../PROJECT_STATUS.md) is stale for role size. It records one page for Company Representative, Company Auditor and OJT Adviser. The current code has 15, 13 and 14 route pages. The five-role routes, guards and browser specs exist. This plan therefore treats the role portals as existing flows that need consistency work, not new builds.

## Phase 1 - Audit

### What was inspected

- Root layout, auth layout and the five role layouts.
- `AppShell`, shell components, shared components and the vendored `ui/` catalog.
- All route page files. The five role groups contain 119 `+page.svelte` files.
- Navigation models, breadcrumb builders and icon maps.
- Design tokens and role theme overrides in `app.css`.
- Feature folders, presentation helpers and server bridges.
- Existing static checks in `apps/web/scripts/` and the role e2e inventory.

No files were changed in Phase 1. This document is the only file added.

### Findings

#### F1. Shell and navigation logic is duplicated (Layout, Navigation)

**Evidence.** Three code paths build the application shell:

- `routes/(student)/+layout.svelte` builds a nav model from `features/student/navigation.ts`.
- `routes/(admin)/admin/+layout.svelte` builds a nav model from `navigation/work-nav.ts` and `admin/page-icons.ts`.
- `features/role-home/components/role-workspace-shell.svelte` builds a third nav model for Adviser, Auditor and Company Representative.

Each path has its own `navModel` derivation and its own active matcher. Breadcrumbs also have three implementations: `admin/navigation.ts`, `navigation/role-breadcrumbs.ts` and `studentBreadcrumbs` in `features/student/navigation.ts`.

**Consequence.** A navigation label, alias or active-state fix must be repeated in up to three places. Navigation drift is likely.

**Fix.** Keep one shell composition and one navigation model. Move role-specific navigation data into one role config. Route layout files become thin wrappers around role shells.

#### F2. Shared components live in the Admin module (Components, Architecture)

**Evidence.** `lib/admin/components/` holds 10 components. Eight are used across roles: `page-header`, `status-badge`, `feedback-state`, `confirm-action`, `filter-bar`, `filter-input`, `filter-select` and `pager`. Outside the `(admin)` route group, 107 files import `#lib/admin/components`. This includes 33 Student route files, 58 Student feature files, 5 Company feature files and 11 Adviser, Auditor or Company Representative route files.

Only `correction-review.svelte` and `verification-assignment-form.svelte` are Admin-specific.

**Consequence.** Student, Company and verification screens depend on an Admin namespace. The shared UI layer has no clear home. Moving or deleting Admin files becomes risky.

**Fix.** Move the eight cross-role components to `lib/components/shared/`. Keep Admin-specific components under the Admin feature module. Update import paths in one mechanical step.

#### F3. Page headers and heading levels diverge (Typography, Components, Content)

**Evidence.** Two PageHeader components exist:

- `lib/admin/components/page-header.svelte` renders a route icon, a 24-29px title and a 13px description. It reads the current pathname to pick the icon.
- `lib/features/student/components/page-header.svelte` renders a 26px title and a 14px description with no icon.

Usage counts: 31 Student pages use the Student header. 26 Admin pages use the Admin header. 22 route pages render a raw `<h1>`. Adviser, Auditor and Company Representative pages use `text-2xl`, `text-2xl leading-8` or `text-xl` for security pages. Role home shells use `text-3xl sm:text-4xl`.

**Consequence.** The same page role has different title size, spacing and structure. Shared header actions are hard to apply consistently. The Admin header couples presentation to route state.

**Fix.** Use one shared PageHeader. It takes a title, optional description, optional icon and an actions snippet. The caller supplies the icon. The component does not read the pathname.

#### F4. RoleHomeShell adds duplicate or missing page headings (Content, Layout)

**Evidence.** `RoleHomeShell` renders `<h1>Welcome, {account.name}</h1>` for 22 Adviser, Auditor and Company Representative pages. Seven of those pages also render their own `<h1>`. The other 15 pages show only the welcome heading, even on detail and form routes.

**Consequence.** Seven pages have two `h1` elements. Fifteen pages have no page-specific `h1`. Screen reader navigation and page titles do not match the visible page task.

**Fix.** Restrict the welcome heading to the role home page. Subpages use the shared PageHeader with their own title. Keep one `h1` per page.

#### F5. Page containers and widths conflict (Layout, Responsiveness)

**Evidence.** `AppShell` gives `main` the default container `mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8`. Nineteen route pages add another `mx-auto max-w-*` container. Eighteen Adviser, Auditor or Company Representative pages add their own container and padding. Examples include `adviser/placements`, `adviser/reviews`, `adviser/cohorts`, `adviser/war`, `auditor/reports` and `company-representative/placements`. Admin uses `.admin-shell main` padding and the `.admin-page-surface` wrapper.

**Consequence.** Padding is doubled on several pages. Content width changes between 4xl, 5xl and 6xl inside the same role. Mobile spacing differs by page.

**Fix.** Let the shell own the page inset. Pages use a shared page stack and an optional width token. Remove nested `max-w-*` and `px-4 py-6` wrappers from role pages.

#### F6. Admin overrides the shared theme (Colors, Typography)

**Evidence.** `app.css` defines the shared oklch preset tokens in `:root` and `.dark`. It then defines a second palette under `.admin-shell, body:has(.admin-shell)` with hex values such as `#edf2f9`, `#1854cd` and `#112540`. A separate dark Admin palette follows. `.admin-shell` also changes the base font size to 14px, sets its own `h1` and `h2` sizes, uses a 14px card radius, and adds table and page-entry animations that other roles do not have.

**Consequence.** Admin looks like a separate product. Design tokens, radius and type scale differ from the other four roles. The design-system catalog does not describe the Admin palette.

**Fix.** Use one token set for all roles. Keep only the Admin banner and section identity tokens, derived from shared tokens. Move Admin density or surface needs to named tokens instead of a palette override. Treat this as a visual change and validate it separately.

#### F7. Status badges are not consistent (Colors, Components)

**Evidence.** `StatusBadge` is imported by 51 feature files and 25 route pages, all through the Admin namespace. Its fallback tone mapping imports `toneForStatus` from `lib/admin/format.ts`. Seven Adviser, Auditor and Company Representative routes render a raw muted pill, for example `rounded-full bg-muted px-2.5 py-1`. Role home cards also render untinted status spans.

**Consequence.** The same status type looks different by role. Tone coverage is partial. A shared badge component depends on an Admin helper.

**Fix.** Make the shared StatusBadge the only status surface. Move general tone mapping to the shared layer. Callers pass semantic tones from their presentation models. Replace raw pills on migrated pages.

#### F8. Feedback, empty and error states have many forms (Components)

**Evidence.** `FeedbackState` is imported in 78 Svelte files. The codebase also contains 99 separate `role="alert"` occurrences and three uses of `HomeEmpty` or `HomeError`. Error containers use both `state-danger-*` tokens and `border-destructive/40`.

**Consequence.** Error messages differ in role, border, radius and tone. Empty results and error results look unrelated. Feedback tone can diverge from the semantic token set.

**Fix.** Use `FeedbackState` for empty and error outcomes on migrated pages. Use the Alert primitives for context notices and form-level messages. Use one semantic danger token set. Keep role home states on the same components.

#### F9. Confirmation dialogs use multiple patterns (Components)

**Evidence.** `ConfirmAction` is shared by Admin, Auditor, Company Representative and Student features. Feature code also imports `ui/dialog` in 16 files and `ui/alert-dialog` in 8 files. Several features implement confirmations directly, for example withdraw, delete-journal, void-time and sign-out dialogs.

**Consequence.** Confirm dialogs differ in labels, button order, pending state, reason handling and focus behavior. Fixes to dialog accessibility must be repeated.

**Fix.** Create one shared `ConfirmDialog`. It supports a SvelteKit form-action mode and a controlled callback mode. Destructive confirmations use the alert-dialog primitive. Keep submit labels, pending state, reason field and focus return in one place.

#### F10. Forms lack one field wrapper (Components)

**Evidence.** 75 files use `FieldLabel`. Nine files use raw `<label>`. Form markup repeats Field, FieldLabel, Input, error and manual id and ARIA wiring, for example in `features/account/profile-settings.svelte`. Optional labels and error wiring depend on each page author.

**Consequence.** Labels, optional markers, hints and error placement drift. ARIA wiring is easy to miss.

**Fix.** Add a shared `FormField` wrapper over `ui/field`. It takes label, optional flag, hint, error and one input snippet. It owns the id, `for`, `aria-invalid` and `aria-describedby` wiring. It performs no validation.

#### F11. Tables use three approaches and lack a mobile layout (Components, Responsiveness)

**Evidence.** `lib/components/app/flexible-table.svelte` is a 33 KB TanStack table with sorting, filtering, paging, selection, column pinning, visibility and reorder. Fourteen Admin route pages use it. Twelve files across roles use `ui/table` directly. Other list pages render card stacks or plain lists. The flexible table renders `Table.Root` inside an `overflow-hidden rounded-md border` block. It has no stacked-row layout for narrow screens.

**Consequence.** List behavior and keyboard interaction vary. Dense tables can overflow or compress on mobile. The strongest table component has an Admin-only path.

**Fix.** Promote the flexible table to shared `DataTable`. Add a responsive stacked-row mode for narrow screens. Use it for record lists. Keep `ui/table` for small fixed tables inside detail panes. Do not migrate a table layout that already works without checking the responsive result.

#### F12. Active navigation, icons and account links differ per role (Navigation)

**Evidence.**

- Active matching has three implementations. Admin matches `/admin` exactly and other items by prefix. `RoleWorkspaceShell` does the same by section. Student uses `activeStudentNav` with longest match and page aliases such as `/student/offers` and `/student/schedule`.
- `work-nav.ts` supports `extraPrefixes` on sections only. Student needs aliases on individual pages.
- Section icons live in `work-nav-icons.ts`. Admin page icons live in `admin/page-icons.ts`. Student icons sit inside `student/navigation.ts`.
- Student account links use labels such as "My profile" and "Resume and documents". The shared `accountUtilities` uses "Profile" and "Account security".

**Consequence.** A new page can be active in one shell and inactive in another. Adding an icon requires edits in a separate map. Labels drift between roles.

**Fix.** Use one navigation config format. It supports section icons, page icons and per-page aliases. Use one active matcher, one breadcrumb builder and one account menu source. Keep approved role labels.

#### F13. Providers mount per shell instead of the root (Application Root)

**Evidence.** `routes/+layout.svelte` imports `app.css` and renders children. `AppProviders` (ModeWatcher and Toaster) mounts inside `AppShell`. The auth layout mounts its own `ModeWatcher`.

**Consequence.** The application root does not own global providers. Every new shell must remember to mount them. Auth and workspace routes use different setups.

**Fix.** Mount ModeWatcher and Toaster once in the root layout. Remove them from `AppShell` and the auth layout. Keep app CSS at the root.

#### F14. Flash and header actions differ by role (Layout, Feedback, Content)

**Evidence.** Student and Admin layouts load `flash` and render `AppFlash`. Adviser, Auditor and Company Representative layouts load only `account`. Company Representative posting pages call `actionToast` from a page `$effect` on `data.flash`. Student header has Inbox and Notifications links with an unread count. Admin header has term context and a failed-notice bell. The other three shells have no header actions.

**Consequence.** Mutation feedback depends on role and page. The header has no common contract. A role can add one-off toast handling.

**Fix.** Define a common layout data shape for flash and optional header actions. Render flash from the role shell. Add header actions only where a real loader field exists. Do not add endpoints for visual symmetry.

#### F15. Spacing and page rhythm drift (Spacing)

**Evidence.** Page root stacks use `gap-4` in 48 files, `gap-6` in 41, `gap-3` in 19, `gap-5` in 7, `gap-2` in 4 and `gap-1` in 3. Adviser pages use `space-y-6` in some files and `flex flex-col gap-6` in others. Admin pages use `gap-6` while most Student pages use `gap-4` or `gap-6`. Nested page padding adds to the shell padding.

**Consequence.** Page rhythm shifts between roles and screens. Density looks accidental rather than intentional.

**Fix.** Use shared page stack spacing. Start from the 4, 8, 12, 16 and 24 pixel steps. Keep smaller inner gaps for related controls. Remove nested page padding.

#### F16. Feature ownership is role-first and some route pages are large (Feature modules)

**Evidence.** `lib/features/` is organized by role: `student`, `company`, `adviser`, `account`, `role-home`, `ojt`, `student-preview` and `design-system`. Admin presentation models live in `lib/admin/*-presentation.ts`, outside `features/`. Adviser, Auditor and Company Representative routes hold most view state inline. The largest route pages are `adviser/placements/[placement]/+page.svelte` (1,480 lines), `student/+page.svelte` (617 lines), `company-representative/postings/[posting]/+page.svelte` (532 lines) and `adviser/war/+page.svelte` (528 lines).

**Consequence.** Domain UI shared by two roles has no clear home. For example, documents appear under Student account, requirements and announcements, and company evidence lives under Company. Large route files mix layout, state and display mapping. The target domain modules named in the task do not exist yet.

**Fix.** Introduce seven domain feature modules for shared presentation: Applications, Jobs, Companies, Documents, OJT, Reports and Users. Keep role folders for role-specific composition. Move files only when a page is migrated or two roles need the same view. Keep business rules in `packages/core`.

### Audit summary by requested area

| Area | Finding | Priority |
| --- | --- | --- |
| Layout | F1, F4, F5, F14 | High |
| Typography | F3, F6 | High |
| Spacing | F15 | Medium |
| Colors | F6, F7 | High |
| Components | F2, F3, F8, F9, F10, F11 | High |
| Navigation | F1, F12 | High |
| Content | F3, F4, F14 | High |
| Responsiveness | F5, F11 | Medium |
| Application root | F13 | High |
| Feature modules | F16 | Medium, incremental |

### Architectural decisions and reasons (Phase 1)

- Keep the existing stack: SvelteKit, Svelte 5 runes, shadcn-svelte, Tailwind tokens, Hugeicons and IBM Plex. No new dependency is needed.
- Keep all route groups, paths, server loads, form actions, auth guards and permission checks. This work changes presentation structure only.
- Keep ADR 0002 boundaries. Feature modules hold presentation models and passive views. Effect services and business rules stay in `packages/core`.
- Keep role scope from the five-role baseline. Do not add new Employer, Adviser or Auditor workflows as part of this refactor.
- Fix consistency before visual redesign. Reuse the preset tokens and current component patterns.

### Files created, modified or removed (Phase 1)

- Created: `docs/plans/frontend-architecture.md`.
- Modified: none.
- Removed: none.

### Tests and validation performed (Phase 1)

- Static inspection with file reads and searches across `apps/web/src`, `apps/web/test/e2e`, `apps/web/scripts` and `docs/`.
- Counts were taken from the current working tree on 31 December 2026.
- No test or type check ran. The worktree has no installed dependencies, so no `node_modules` directory is present.
- No browser review ran. The review is static only.

### Remaining issues and recommended next steps (Phase 1)

- Approve or change the Phase 2 decisions below.
- Run `bun run prepare:worktree` before Phase 3 checks.
- Treat the responsive and accessibility gaps in this audit as code evidence only. Browser checks belong to Phase 5.

## Phase 2 - Architecture plan

### Target layers

1. **Application Root** - `routes/+layout.svelte` and `+error.svelte`. It owns global CSS, ModeWatcher, Toaster and the global error boundary. Auth session and role guards stay in `hooks.server.ts`. Root files hold no business logic.
2. **Role Layouts** - `lib/shell/`. Each role has a shell that composes AppShell with its role config. Layouts own role chrome only: navigation, breadcrumbs, account menu, header actions, flash and content surface. They fetch no data. Route layout server files keep loading role data.
3. **Shared UI Components** - `lib/components/shared/` for Catalyst cross-role components. `lib/components/ui/` stays the vendored shadcn-svelte catalog. Shared components take props and callbacks and hold no route knowledge or business logic.
4. **Feature Modules** - `lib/features/<domain>/` for shared domain presentation: Applications, Jobs, Companies, Documents, OJT, Reports and Users. Role folders hold role-specific composition and flows. Transport stays in `lib/server/` and route files.

### Target folder structure

```text
apps/web/src/
  app.css
  app.html
  hooks.server.ts
  routes/
    +layout.svelte                 # application root: CSS, providers
    +error.svelte                  # new global error boundary
    (auth)/...                     # auth routes and auth shell
    (student)/+layout.svelte       # thin wrapper around StudentShell
    (admin)/admin/+layout.svelte   # thin wrapper around AdminShell
    (company-representative)/...   # thin wrapper around EmployerShell
    (adviser)/...                  # thin wrapper around AdviserShell
    (auditor)/...                  # thin wrapper around AuditorShell
    ...                            # routes unchanged
  lib/
    shell/
      app-shell.svelte
      app-sidebar.svelte           # new, extracted from AppShell
      app-header.svelte            # new, extracted from AppShell
      app-nav.svelte
      app-breadcrumbs.svelte
      app-account-menu.svelte
      app-flash.svelte
      theme-toggle.svelte
      role-shell.svelte            # shared composition for role layouts
      role-config.ts               # role labels, links, navigation, account links
      student-shell.svelte
      admin-shell.svelte
      employer-shell.svelte
      adviser-shell.svelte
      auditor-shell.svelte
    navigation/
      work-nav.ts                  # one navigation model for all roles
      active-route.ts              # one active matcher
      role-breadcrumbs.ts          # one breadcrumb builder
      work-nav-icons.ts            # shared section icons
    components/
      ui/                          # vendored shadcn-svelte primitives, unchanged
      shared/
        page-header.svelte
        data-table.svelte
        status-badge.svelte
        confirm-dialog.svelte
        form-field.svelte
        feedback-state.svelte
        filter-bar.svelte
        filter-select.svelte
        filter-input.svelte
        pager.svelte
    features/
      applications/
      jobs/
      companies/
      documents/
      ojt/
      reports/
      users/
      account/
      role-home/
      student/
      company/
      adviser/
      auditor/
      admin/
      design-system/
      student-preview/
    server/                        # existing server bridges, unchanged
```

The tree is a target. Phase 3 creates only the new shell and shared component files. Feature folders appear as pages migrate.

### Role layouts

| Role (task label) | URL prefix | Shell | Priority | Role-specific behavior to keep |
| --- | --- | --- | --- | --- |
| Student | `/student` | `StudentShell` | 1 | Onboarding without the sidebar. Inbox and Notifications header actions. Graduate notice. |
| Admin | `/admin` | `AdminShell` | 2 | Active term in header. Failed-notice bell. Admin page surface. |
| Company Representative (Employer) | `/company-representative` | `EmployerShell` | 3 | Company membership context. Existing posting and application flows. |
| OJT Adviser | `/adviser` | `AdviserShell` | 4 | Review counts and assigned scope from existing loaders. |
| Company Auditor | `/auditor` | `AuditorShell` | 5 | Review queue context from existing loaders. |

Every role layout server load returns a shared shape: `account`, optional `flash` and optional header data. Do not add loader fields that the current backend cannot supply.

### Component responsibilities

| Component | Responsibility | Must not |
| --- | --- | --- |
| `AppShell` | Shell grid, skip link, content outlet and slot wiring | Read role config, fetch data or mount providers |
| `Sidebar` | Brand, navigation, footer account slot and collapsed state | Decide active routes or role labels |
| `Header` | Mobile nav trigger, collapse control, breadcrumbs, role badge, action slot, theme toggle | Build breadcrumbs or read route data |
| `PageHeader` | One page `h1`, optional description, optional icon, actions snippet | Read the pathname or import navigation maps |
| `DataTable` | Shared record table with sorting, filtering, selection, paging and a narrow-screen stacked mode | Contain role-specific cell logic. Cells arrive as snippets |
| `StatusBadge` | Status label with semantic tone and optional icon | Guess business status from raw strings when the feature can pass a tone |
| `ConfirmDialog` | Accessible confirmation, reason field, pending state and focus return | Run business logic. The caller supplies an action or callback |
| `FormField` | Label, optional marker, hint, error and ARIA wiring for one control | Validate input or own form state |
| `FeedbackState` | Shared empty and error state | Replace context alerts inside content |
| `FilterBar`, `Pager` | Shared list filters and pagination controls | Depend on an Admin path |
| `RoleShell` | Compose AppShell with role config, shell data and role header actions | Fetch data |

### Navigation model

Replace the three navigation shapes with one model in `lib/navigation/work-nav.ts`.

- Sections hold an id, label and section icon.
- Pages hold an href, label, optional page icon, optional exact flag and optional alias prefixes.
- Account links hold one label per role and point to the role profile and security routes.
- One matcher returns the active page with longest-prefix and alias rules.
- One breadcrumb builder uses the same config plus a small label map for dynamic segments.
- Student aliases move into the page config. Admin page icons move into page config. The separate `admin/page-icons.ts`, `admin/navigation.ts` and `student/navigation.ts` become thin or disappear.

Existing unit tests in `lib/admin/test/navigation.test.ts` and `lib/navigation/test/work-nav-issue-42.test.ts` must keep passing. Add tests for Student aliases, account links and breadcrumbs.

### Feature module ownership

| Target module | Sources to absorb over time | Responsibility |
| --- | --- | --- |
| Applications | Student recruitment applications, company applications, interview and offer display | Application lists, detail, compare, submission, status and offer UI |
| Jobs | Student discovery and saved searches, company postings, posting presentation helpers | Posting discovery, posting form, preview and publication states |
| Companies | Company verification and evidence, company profile settings, authority forms, student company directory | Company profile, claims, authority, verification evidence and directory |
| Documents | Student document library, pickers, attachments and file rows | File library, upload, preview, version and attachment UI |
| OJT | Student placement, work records, journal, time, WAR, records, narrative, adviser work screens, OJT helpers | Placement, requirements, hours, reports, evaluation and completion UI |
| Reports | Admin reports presentation, adviser queues, auditor reports and export controls | Report lists, filters, summaries and export actions |
| Users | Account screens, Admin roster, student form, import and staff presentation | Profiles, security, roster, enrollment and account administration UI |

Rules for this move:

- Role folders stay for role-specific composition. Do not duplicate a domain component per role.
- Move a file when its page is migrated or when a second role needs it. Do not perform a big-bang move.
- Business rules stay in `packages/core`. Frontend feature modules hold presentation models and display helpers only, as ADR 0002 requires.
- Admin presentation files move under `features/admin/` or a domain module when touched.

### Migration slices

Each slice is small and separately reviewable. Route paths, server actions and permissions do not change.

1. **Foundation (Phase 3)**
   - Move ModeWatcher and Toaster to the root layout. Remove duplicate mounts.
   - Extract Sidebar and Header from AppShell.
   - Create `lib/components/shared/` and move the eight shared components. Update imports with no markup changes.
   - Add `PageHeader`, `DataTable`, `ConfirmDialog` and `FormField` beside them.
   - Consolidate navigation config and add the role shells. Route layouts become thin wrappers.
   - Add the global `+error.svelte`.

2. **Student (Phase 4, priority 1)**
   - Wire StudentShell and shared PageHeader.
   - Replace the Student PageHeader file.
   - Adopt shared StatusBadge, ConfirmDialog and FormField on main Student flows.
   - Validate onboarding, home, Explore internships, apply, placement, requirements, time records, WAR, records, profile, requests and security.

3. **Admin (Phase 4, priority 2)**
   - Wire AdminShell. Keep the Admin surface as a token-based variant.
   - Use the shared PageHeader with an explicit icon.
   - Converge the Admin palette and type scale as a separate visual step after approval.
   - Adopt DataTable, ConfirmDialog and FormField on Admin list and settings pages.
   - Validate students, import, staff, terms, sections, courses, companies, verification, audit, archive, health and settings.

4. **Company Representative / Employer (Phase 4, priority 3)**
   - Remove RoleHomeShell from subpages and add one PageHeader per page.
   - Adopt shared StatusBadge, DataTable, FormField and ConfirmDialog on postings, applications, evidence, authority, registration, inbox and placements.
   - Keep existing approved flows. Do not add Calendar, Interviews or Offers destinations without a scope decision.
   - Validate registration, authority, evidence, posting, application review, interview, offer, conversation and vacancy specs.

5. **OJT Adviser (Phase 4, priority 4)**
   - Remove RoleHomeShell from subpages and remove nested page containers.
   - Use shared PageHeader, StatusBadge, DataTable and FormField on placements, review queue, WAR, templates, cohorts and security.
   - Move the placement workspace view model out of the 1,480-line route when that page is migrated.
   - Validate adviser work records, cohort limits and review flows.

6. **Company Auditor (Phase 4, priority 5)**
   - Apply the same shared shell, header, badge and table components.
   - Keep only essential audit and verification screens. Do not add new review workflows.
   - Validate registration, verification queue, authority, evidence, postings, company archive and continuity specs.

7. **Cleanup (end of Phase 4)**
   - Remove old component paths, duplicate navigation files and `RoleWorkspaceShell`.
   - Remove RoleHomeShell heading behavior.
   - Delete unused import shims.

### Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Admin visual change from one shared palette | Apply in its own slice. Compare representative pages in light, dark, mobile and desktop. |
| Import churn from moving shared components | Move paths in one mechanical change with no markup edits. Run typecheck and unit checks. |
| Heading changes break e2e selectors | The e2e suite has 125 heading selectors. Run affected role specs. Change tests only for intended heading changes. |
| Navigation regression | Extend existing navigation unit tests with Student aliases, breadcrumbs and account links. Run role browser specs. |
| Table migration changes dense layouts | Migrate only record lists. Check mobile stacked mode and keyboard order per page. |
| Scope creep | Keep routes, actions and permissions unchanged. Reject new role workflows without a plan change. |

### Files planned for Phases 3-5

**New**

- `apps/web/src/routes/+error.svelte`
- `apps/web/src/lib/shell/` with AppShell parts, `role-shell.svelte`, role config and five role shells
- `apps/web/src/lib/navigation/active-route.ts`
- `apps/web/src/lib/components/shared/` with the shared components listed above

**Modified**

- `apps/web/src/routes/+layout.svelte`
- `apps/web/src/routes/(auth)/+layout.svelte`
- Five role layout files and their layout server files where flash or header data is added
- `apps/web/src/app.css` for token consolidation
- Migrated role pages and feature files, slice by slice
- `apps/web/src/lib/components/app/` and `lib/admin/components/` import paths

**Removed after migration**

- `apps/web/src/lib/admin/components/` shared components and Admin path
- `apps/web/src/lib/features/student/components/page-header.svelte`
- `apps/web/src/lib/features/role-home/components/role-workspace-shell.svelte` and its heading wrapper
- Duplicate navigation files: `lib/admin/navigation.ts`, `lib/admin/page-icons.ts` and `lib/features/student/navigation.ts`
- `apps/web/src/lib/components/app/flexible-table.svelte` after the DataTable move

### Tests and validation plan (Phases 3-5)

- After each slice: `bun run check` (format, lint, Svelte checks, native tag check, UI barrel check, color check, role coverage, typecheck, architecture).
- Unit tests: `bun run test:unit -- --run --project unit`; component tests with `--project component`.
- Integration tests: run only when a slice touches shared server helpers. Prefer none, because routes, actions and server logic stay unchanged.
- E2E by role. The suite has 39 specs. Run the affected specs locally. Run `bun run test:e2e:review` before merging changes to shared Admin flows or browser fixtures.
- Responsive and keyboard review with the browser tool on the changed pages at mobile, tablet and desktop. Check both themes for the palette change and reduced motion for animation changes.
- Confirm every route still resolves. Check direct cross-role requests still return 403 with `auth-roles.e2e.spec.ts` and `session-revocation.e2e.spec.ts`.
- Confirm `bun run check:role-coverage` still passes after any spec change.

### Decisions requested for approval

1. **Shared palette:** remove the Admin hex palette override and keep only Admin banner and group accent tokens. Alternative: keep a documented Admin variant token block. Recommendation: one shared palette.
2. **Shared component location:** move cross-role components from `lib/admin/components` to `lib/components/shared` and `lib/components/app` shell files to `lib/shell`, with one mechanical import update. Recommendation: move.
3. **Page heading policy:** one `PageHeader` and one `h1` per page. Move the RoleHomeShell welcome heading to role home pages only. Recommendation: do it.
4. **DataTable scope:** promote the flexible table as `DataTable` and use it for record lists. Keep `ui/table` for small fixed tables. Recommendation: do it.
5. **Role naming:** keep product labels "Company Representative" and "Company Auditor" in the interface. Use "Employer" only as the shell/folder alias. Recommendation: keep product labels.
6. **Scope:** do not add new role workflows during this refactor. Complete and polish existing flows only. Recommendation: keep the current approved five-role scope.

### Remaining issues and recommended next step

Phase 3 starts only after approval of the six decisions. Phase 3 will not touch role page markup until the foundation passes `bun run check`.

Static audit only. Browser layout, contrast, keyboard and screen reader checks remain for Phase 5. The worktree needs `bun run prepare:worktree` before any check runs.

## Implementation record (31 December 2026)

### Phase 3 - Foundation (completed)

- Moved `ModeWatcher` and `Toaster` to the application root. Removed duplicate mounts from the auth layout, document shell, catalog shell and design-system page.
- Moved shell components from `lib/components/app` to `lib/shell`. Extracted `app-sidebar.svelte` and `app-header.svelte` from `app-shell.svelte`. Added shared sidebar metrics constants and a global `+error.svelte`.
- Moved the cross-role components from `lib/admin/components` to `lib/components/shared`: `page-header`, `status-badge`, `feedback-state`, `filter-bar`, `filter-input`, `filter-select`, `pager`, and `confirm-action` as `confirm-dialog`. Moved the two Admin-only components to `lib/features/admin/components`.
- Added `data-table.svelte` from the old flexible table. Desktop behavior stays the same. Narrow screens render stacked rows with visible column labels and a single table DOM.
- Added `form-field.svelte`, `status-tone.ts` and shared UI types. `ConfirmDialog` now uses AlertDialog, supports form-action and controlled modes, and shows pending state, reason fields and errors.
- Replaced the three navigation and breadcrumb implementations with one model in `lib/navigation/work-nav.ts`, one matcher in `activePage`, one breadcrumb builder in `role-breadcrumbs.ts`, and one icon registry. Preserved all role routes, active rules, Student aliases, graduated filtering and breadcrumb behavior. Fixed the role breadcrumb fallback so exact home pages no longer match subroutes.
- Added five role shells: `student-shell`, `admin-shell`, `employer-shell`, `adviser-shell` and `auditor-shell`, with a shared `role-shell.svelte`. Route layout files are thin wrappers. Deleted `role-workspace-shell.svelte`, `features/student/navigation.ts`, `lib/admin/navigation.ts`, `lib/admin/page-icons.ts` and `lib/admin/identifiers.ts`.
- Added navigation behavior tests in `apps/web/src/lib/navigation/test/navigation-behavior.test.ts` and a FormField component test with a harness fixture.

### Phase 4 - Migration (completed)

- **Student:** All Student pages and shared company inbox pages point to the shared PageHeader. The Student home hero uses PageHeader under its stage label. The old Student PageHeader file is deleted.
- **Admin:** Admin pages use the shared PageHeader through the thin `admin-page-header` icon wrapper. Shared components and DataTable are imported from `lib/components/shared`. Removed the Admin hex palette, 14px base font, heading overrides and custom button, card and input radius overrides. Kept the Admin banner and group accent tokens. The Admin surface uses the shared radius token.
- **Company Representative (Employer):** Removed RoleHomeShell from all subpages and kept it only on the role home. Added one PageHeader per page, removed the nested page container on placements, replaced muted status pills with StatusBadge, removed the duplicated "(optional)" suffix on the archive reason, and moved page titles out of the reusable application page components.
- **OJT Adviser:** Replaced raw headings with PageHeader on reviews, cohorts, security, profile, questions, placements, placement workspace, completion, narrative, templates and war. Moved action buttons into PageHeader actions. Removed nested page containers and used FeedbackState for load errors on placements, templates and war.
- **Company Auditor:** Removed RoleHomeShell from all subpages, added PageHeader, fixed duplicate headings on company and posting pages, removed the nested container on reports, and replaced muted status pills with StatusBadge.
- **Shared account forms:** Migrated `profile-settings.svelte` and `company-profile-settings.svelte` to `FormField`, including error and hint ARIA wiring.
- **Browser selectors:** Updated affected e2e dialog selectors from `dialog` to `alertdialog` for ConfirmDialog flows in Admin, Auditor, Company Representative and posting pages.

### Architecture enforcement

Added two layers of enforcement:

- Oxlint rules in `oxlint/plugins/architecture.js`: `catalyst-architecture/frontend-layer-imports`, `catalyst-architecture/no-legacy-frontend-imports`, `catalyst-architecture/role-layout-shell-only`, and `catalyst-architecture/role-layout-cross-role-server`.
- Svelte-aware repository check and test: `apps/web/scripts/frontend-architecture.ts`, `apps/web/scripts/check-frontend-architecture.ts` and `apps/web/test/frontend-architecture.test.ts`.
- Wired `check:frontend-architecture` into `check:fast` and the frontend architecture test into `check:architecture`. Updated `AGENTS.md` with the new check.

### Phase 5 - Validation

- `bun run check`: passed. Includes format, lint, Svelte checks, native tags, UI barrels, colors, frontend architecture, role coverage, typecheck and architecture tests.
- `bunx vp test --run --project unit`: 90 files and 843 tests passed.
- `bunx vp test --run --project component --testTimeout=30000`: 16 files and 62 tests passed.
- Browser e2e validation:
  - `bun run test:e2e:review`: 18 tests passed. Covers Admin flows, terms, sections, import security, MFA and session revocation.
  - Focused specs: auth-roles, admin-shell, admin-chrome, admin-record-actions, admin-operations, admin-governance, company-archive, representative-vacancy, posting-takedown, auditor-continuity, registration and phase-6-adviser-work-records.
  - Fixed two pre-existing test selector problems caused by duplicate home quick-action and sidebar links. Scoped the selectors to the role content area.
  - Fixed test-only database issues in auditor-continuity: removed premature client closes before assertions and scoped VerificationRequest assertions to the reference created by each test.
  - Final reruns of posting-takedown, registration and auditor-continuity: all tests passed, including all three Auditor continuity tests and the credential tests.
- Manual visual review at mobile, tablet and desktop widths, dark and light modes, 200% zoom and screen reader checks remains for the portal owners. Automated browser coverage did not include a full visual comparison.

### Continuation record (31 December 2026)

Subsequent slices completed:

- **Domain feature modules:** extracted `applications`, `companies`, `documents`, `jobs`, `reports` and `users` under `apps/web/src/lib/features/`. The OJT module was created earlier. Admin presentation helpers moved to `lib/features/admin`.
- **Architecture rules:** the Oxlint plugin and repository check now share rule data from `oxlint/plugins/frontend-architecture-config.js` and its declaration file.
- **Confirmation dialogs:** all confirmation dialogs now use shared `ConfirmDialog`. The six remaining `ui/dialog` files are edit or selection forms: Admin course editor, Company Representative bulk decision and offer reissue, Student reschedule request, and saved-search rename/update forms.
- **Forms:** `FormField` adoption now covers onboarding, applications, offers, external requests, work records, journals, time records, WAR, MOA, overtime, documents, Admin setup, Admin operations, authentication forms, posts, company registration and profile settings. Remaining Field primitives are mainly custom controls, file pickers, checkbox or radio groups, filter controls and fields with custom error ids.
- **Flash:** the Company Representative layout reads posting flash once and renders it through shared `AppFlash`. The Adviser and Auditor layouts now read `adviser_flash` and `auditor_flash` into their role shells. Auditor evidence approvals, evidence corrections and registration decisions use `setAuditorFlash`; the queue-local `registration-result` cookie and page toast were removed. The Adviser layout has no redirect action producer yet.
- **Shared server bridges:** moved account security, communication inbox/form and download helpers out of role server directories into common modules. Moved the Representative placement loader to `lib/server/representative/placements.server.ts` and shared work pagination to `lib/server/work-page.server.ts`. The cross-role server rule now checks every role route file, not only layout server files.
- **Browser fixture isolation:** application and student work-record fixtures use per-seed run keys for students, enrollments, postings, placements, sections, advisers and files. Posting takedown and student onboarding test 1 use dedicated student accounts. Admin governance health-alert tests change only their own setting row.
- **Visual and accessibility remediation:** shared light-mode muted and destructive contrast was adjusted, dark-mode primary text gets an accessible ink token, destructive button and badge text uses the danger ink token, mobile DataTable layout constrains grid columns and wraps long cell text, and heading order was corrected on Auditor evidence, Student postings and Student profile sections.
- **Tests:** added navigation behavior tests, FormField tests, extended ConfirmDialog tests and architecture rule tests. Fixed pre-existing e2e fixture isolation problems found during validation where they blocked affected specs.

### Remaining gaps and recommended next steps

- A small set of fields remains outside `FormField` because of custom error ids, file upload state, grouped controls or filter layouts. Move them when a form is next edited, or extend `FormField` with an explicit custom error id when required.
- Non-confirmation dialogs remain on `ui/dialog` because they are data-entry forms rather than confirmations. Keep `ConfirmDialog` for confirmation and keep form dialogs distinct.
- The Adviser layout consumes role flash, but no Adviser route action redirects with feedback yet. Add producers only when an Adviser workflow needs redirect feedback.
- Shared server bridges are now in common modules and the route-group rule blocks cross-role role-server imports. Continue keeping shared server helpers outside role directories.
- Most overlapping student and enrollment fixtures are isolated, but some specs still mutate shared global state and should run individually: student-onboarding test 2 changes current policy rows, auditor-continuity test 3 deactivates other active Auditors, admin-record-actions and admin-operations change shared base assignments, and evidence deletes global evidence rows.
- Automated viewport, theme, 200% zoom, overflow and targeted accessibility checks now run in the browser audit. Manual screen-reader, physical-device and final visual sign-off at mobile, tablet and desktop widths remains for portal owners.

### Final validation summary (31 December 2026)

- `bun run check` passed after the final changes.
- Unit suite: 90 files and 853 tests passed.
- Component suite: 16 files and 67 tests passed.
- Browser suites verified after the refactor include the Admin review group, role shell checks, confirm-dialog flows, Admin forms, Adviser work records, Employer posting/registration flows and focused Student forms.
- Follow-up verification: `evidence.e2e.spec.ts` and `registration.e2e.spec.ts` passed with the shared Auditor flash. Ten browser tests across `application-submission`, `application-review`, `application-conversation`, `interview-rounds`, `offer-lifecycle` and `posting-takedown` passed with two workers after fixture isolation. The automated role audit covered 390, 768 and 1440 pixel widths, light and dark themes and 200% zoom with zero overflow or axe findings after the fixes. Run specs that mutate shared policy, Auditor guard or base assignment state individually.

### Follow-up gaps (31 December 2026)

| Item | Status | Notes |
| --- | --- | --- |
| Adviser and Auditor flash | completed | Adviser and Auditor layouts read role flash. Auditor redirect decisions use the shared flash cookie instead of a page-local cookie toast. |
| Cross-role server bridge imports | completed | Shared server bridges moved to common server modules and role route groups are checked for cross-role server imports. |
| Browser fixture isolation | completed | Overlapping student and enrollment fixtures use run-scoped data; residual global-state specs are listed under remaining gaps. |
| Visual and assistive-technology review | automated checks completed | Automated responsive, theme, zoom, overflow and targeted axe checks completed. Manual portal-owner screen-reader and visual sign-off remains. |
