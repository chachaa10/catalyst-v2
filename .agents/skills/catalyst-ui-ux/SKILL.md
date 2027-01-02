---
name: catalyst-ui-ux
description: Design, revise and audit Catalyst interfaces for admin, adviser, Company Auditor, Company Representative and student roles. Use for the professional job-site style across the student portal, layout, tables, forms, workflows, loading and streaming states, responsive behaviour, accessibility and motion in this SvelteKit app.
---

# Catalyst UI and UX

Start from the real route, loader and permission gate. Put the next user decision first on screen. Choose components and tokens around that decision.

For any student-facing page, shared student component or student prototype, read [Student portal design](references/student-portal.md) before setting the hierarchy. Use Explore internships as the visual benchmark. Apply this guidance only to the student experience. Keep the requested scope and mode.

## Decide the mode first

**Review-only audit.** Use this branch when the user asks for an audit, review, critique or evaluation and does not ask for a fix. Report evidence, consequences ordered by priority and a precise fix for each finding. Stay inside the requested scope. Make no file changes. Run no auto-fix. Use the browser only when the user asks for it or when browser evidence is already available. Name any evidence you did not collect as a gap.

**Implementation.** Use this branch when the user asks to design, build, revise or fix a screen. Apply changes only in this branch. Verify the branches the change touches and report the rest as gaps.

Limit verification and state coverage to affected branches in both modes. A minor edit needs the affected state only. It does not need every route state. Honour the tools available in the session. A missing browser tool means code evidence plus a stated gap, never a claimed screenshot pass. Run `bun run check` after implementation edits. Keep its auto-fix inside the requested scope. Report auto-fix rewrites of shared or unrelated files as a gap and leave those files as they were.

## Workflow

1. Identify the role, object, decision and primary action
   - Read `AGENTS.md` in the repository root and `docs/adr/0003-design-system.md`. Open the route file and its sibling server file under `apps/web/src/routes/`.
   - Trace each visible field to a loader field and a server gate. Record the empty and error handling. Admin pages branch on result objects and render `FeedbackState` for empty and error outcomes.
   - Open the catalog files under `apps/web/src/routes/design-system/` and `apps/web/src/lib/features/design-system/components/`. Read tokens in `apps/web/src/app.css`, the preset in `apps/web/components.json`, part exports under `apps/web/src/lib/components/ui/`, and role navigation in `apps/web/src/lib/navigation/work-nav.ts`.
   - Done when one sentence names the role, object, decision and primary action, and each visible field has a source field, a gate and a fallback.

2. Set the hierarchy
   - Give each region one strongest cue and one job. Reserve the strongest cue for the next decision in that region. Aim for one primary action per region.
   - Group facts through proximity, alignment and a shared region. Keep inner gaps smaller than the gap at each group boundary.
   - Start spacing from 4, 8, 12, 16 and 24 pixels. Change a value only with a density reason tied to the content.
   - Keep scan order equal to reading order and tab order. Show labels on screen. Disclose secondary facts behind a labelled control named after its result.
   - Reserve badges for status facts that change the next step. Pair colour with a text label and, where the pattern uses one, an icon.
   - In an audit, use this step as the judging criteria. In implementation, sketch scan order, regions, cues and disclosure points before coding.
   - Read [references/role-examples.md](references/role-examples.md) when a redesign needs paired concrete examples from Catalyst screens.
   - Done when the sketch or the audit notes name scan order, regions, the strongest cue per region and the primary action.

3. Build inside the existing system, or specify the fix
   - Compose screens from `PageHeader`, `FeedbackState`, `StatusBadge` and `ConfirmDialog` under `apps/web/src/lib/components/shared/`, falling back to route-local patterns where a screen already establishes one.
   - Import interface parts from the part index file. The button part shows the pattern at `#lib/components/ui/button/index.js`. Keep IBM Plex Sans for text and IBM Plex Mono for counts and identifiers through the theme tokens. Add no new font family.
   - Use Hugeicons for every interface icon. Render icons with `HugeiconsIcon` from `@hugeicons/svelte`. Import each icon as a per-icon default import from `@hugeicons/core-free-icons/<IconName>` and select a name that matches the live catalog. Type a dynamically selected icon as `IconSvgElement` from `@hugeicons/svelte`. Set `aria-hidden="true"` on decorative icons. Give every icon-only button a meaningful accessible label.
   - Map rows and fields to loader facts. Show a missing fact as an em dash or `Not set`, following existing cell patterns. Keep permission checks and validation on the server.
   - In an audit, write the precise fix per finding instead of building. Name the owning file and the component or pattern to change.
   - Read [references/tables-and-dashboards.md](references/tables-and-dashboards.md) for table and dashboard work. Read [references/forms-and-workflows.md](references/forms-and-workflows.md) for form and workflow work. Read [references/loading-and-streaming.md](references/loading-and-streaming.md) before changing page loaders, pending UI, skeletons or streaming states. Read [references/responsive-accessibility-motion-qa.md](references/responsive-accessibility-motion-qa.md) before responsive, accessibility or motion checks.
   - Done when every visible value traces to a loader fact, every status carries text, every action respects the server gate, and every control has a visible label or an accessible name. In an audit, done when each finding names its file and fix.

4. Critique, fix and verify in proportion to the change
   - Read [references/critique-and-delegation.md](references/critique-and-delegation.md) for redesigns and audits.
   - Name each failure from gathered evidence. Write the expected behaviour in one sentence.
   - Review-only mode stops at the finding. Implementation mode applies the smallest correction in the owning file and repeats the same check that exposed the symptom.
   - Verify the affected screens, states and widths. Cover both widths and both colour modes only when the change touches layout or theme. Cover keyboard, dialog and reduced motion only when the change touches those behaviours. Follow `AGENTS.md` for the browser tooling and the seed accounts in `docs/agents/dev-login.md`.
   - Done when each logged symptom has a fresh pass on the same check, or an explicit unresolved note that names the blocking fact and the coverage gap.

5. Report the result
   - Review-only mode: list findings by consequence with evidence, the precise fix per finding and the gaps.
   - Implementation mode: name the role, object, decision and primary action, then list changed files, reused components and tokens, checks with results, browser evidence for the states exercised and unresolved risks.
   - Done when a reviewer can locate every claim in a named file, check output or screenshot, and can repeat every check from the report.

## Requirements

- The server gate guards restricted reads and every mutation.
- Route pages stream page data through the shared pending boundary and `PageSkeleton`. Page loads keep guards, redirects and HTTP errors awaited outside the deferred promise. Skeleton wrappers carry `role="status"`, `aria-busy="true"` and an sr-only label.
- Status, selection and progress carry text labels accessible to assistive technology.
- Keyboard users reach the primary action, operate dialogs and regain focus on the trigger after a dialog closes.
