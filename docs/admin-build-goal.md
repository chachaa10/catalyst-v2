# Admin Build Goal

Status: done. Owner: parent session. Date: 2026-11-12. All lanes merged. Checks pass.

## Goal

Finish all admin pages in `docs/admin-pages.md`. Use the Front Desk palette in `DESIGN.md`. Use impeccable and Stitch for visual quality. Read docs before code. Update docs after code.

## Scope A

Build Phase A plus Phase B plus Phase C. Shell covers group layout and sidebar and role guard. Overview covers dashboard cards. People covers students and advisers and auditors. Academics covers terms and sections and courses.

## Scope B

Placements covers list and detail and overrides. Companies covers firms and memberships and MOAs. Decisions covers approvals inbox. Reports covers hub and five reports. Governance covers audit and archive and requests.

## Design Rules A

- Follow `DESIGN.md`.
- Use the subtle surface for the page ground and the white surface for panels.
- Use blue for action and one orange marker for attention.
- Use Libre Franklin from `/fonts`.
- Use the company logo from `public/`. Do not use the campus photo as decoration.
- Keep one arch motif per view. No gradient text.

## Design Rules B

- No glass. No nested cards.
- Keep mobile card lists below 768px. Keep tables on desktop.
- Keep controls at 48px with labels above fields.
- Do not set body text below 16px.

## Technical Rules A

Follow `docs/architecture.md`. Expose modules only through public facades. Keep Prisma imports inside persistence. Use one transaction for state change and audit row. Check admin role in layout server file.

## Technical Rules B

Check permission again in each action. Hide action in UI when permission lacks. No MFA gate. Password sign-in only. Student ID plus `lcc` remains initial password. Section holds program and term.

## Technical Rules C

Section course holds course and adviser. Placement keeps adviser of record. Company suspension uses reason. Verification reopen returns to submitted. Use short sentences.

## Docs A

Update `docs/admin-pages.md`. Mark built pages as Done. Update `docs/progress.md`. Move slices to Done. Update `docs/handoff.md`. Record pages and verification.

## Docs B

Update requirements only if behavior changes. Keep DBML in sync if schema changes.

## Done A

All routes in section 6 render. Role guard blocks non-admin users. `bun run check` passes. `bun run check-types` passes.

## Done B

Visual check at 1440 and 390 passes. Docs show Done status. Changes committed and pushed.

## Lanes A

Lane Shell covers guard and sidebar and dashboard. Lane People covers students and advisers and auditors. Lane Academics covers terms and sections and courses.

## Lanes B

Lane Companies covers firms and placements and approvals. Lane Reports covers reports and audit and archive.

## Recovery

If context compresses, read this file first. Then read admin pages and design and progress and handoff. Then read auth shell for visual reference. Then continue the open lane.
