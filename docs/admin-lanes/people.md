# Admin Lane People

Status: done. Owner: people lane worker. Date: 2026-11-12.

## Goal

Build student pages plus adviser pages plus auditor pages. Use placeholder data with clear wiring notes for core work. Reuse the shell lane layout and guard.

## Students

- /admin/students. Student list with filters and counts.
- /admin/students/new. Student create form.
- /admin/students/import. Student import flow in three steps.
- /admin/students/[id]. Student detail with five tabs.

## Advisers

- /admin/advisers. Adviser list with filters and counts.
- /admin/advisers/new. Adviser create form.
- /admin/advisers/[id]. Adviser detail with four tabs.

## Auditors

- /admin/auditors. Auditor list with filters and counts.
- /admin/auditors/new. Auditor create form.
- /admin/auditors/[id]. Auditor detail with three tabs.

## Data

Placeholder rows live in one shared lib file. The file is apps/web/src/lib/admin/people.ts. Wiring notes mark each future core connection. No Prisma import exists in the placeholder layer.

## Design

Inputs use 48px height with labels above each field. Tables show on desktop. Card lists show below 768px. Colors use the subtle surface for the page ground, the white surface for cards, and blue for actions.

## Checks

Svelte sync passes and writes route types. Svelte check reports 25 errors in 14 files. All 25 errors sit in files the lane never touched. No error sits in a people lane file. The full bun run check needs env values that are missing here. The blockers are varlock secrets for mail plus storage plus realtime.

## Risks

Core wiring is still open for lists and forms. The role guard belongs to the shell lane. Password rules need the identity facade.
