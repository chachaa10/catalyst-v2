# Academics lane

## Scope

Terms, sections, section courses, catalog, permissions.

## Routes

- `/admin/terms`, `/admin/terms/new`, `/admin/terms/[id]` with state change action.
- `/admin/sections`, `/admin/sections/new`, `/admin/sections/[id]` with roster.
- `/admin/section-courses`, `/admin/section-courses/new`, `/admin/section-courses/[id]` with adviser reassign action.
- `/admin/catalog` is read only. `/admin/permissions` saves the access matrix.

## Core module

`packages/core/src/modules/academics` holds the contract, domain rows, application functions, Prisma repository, layer, and public facade. The facade also exports row types for page servers.

## Notes

- The lane worker output was unusable. The lane files were reviewed by hand and merged without the lane layout and page dups.
- The section courses list page fans out through `getSection` per section. Sections stay few, so the cost stays low.
- `admin.server.ts` wraps `loadAdminActor` and adds `requireAdmin` plus error helpers. No lane route needed edits.
