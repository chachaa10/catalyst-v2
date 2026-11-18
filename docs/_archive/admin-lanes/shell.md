# Admin Shell Lane

Status: Done. Date: 2026-11-12.

## Scope

This lane builds the admin group layout, the role guard, the sidebar, the top bar, and the breadcrumbs. It builds the dashboard with Phase A cards. It builds the profile page and the security page. It adds no MFA. Password sign-in only.

## Routes

| Route | File | Check |
| --- | --- | --- |
| `/admin` | `apps/web/src/routes/admin/+page.svelte` | Layout guard blocks non-admin users. Dashboard shows Phase A cards. |
| `/admin/settings/profile` | `apps/web/src/routes/admin/settings/profile/+page.svelte` | Layout guard blocks non-admin users. Email stays read-only. Name is editable. |
| `/admin/settings/security` | `apps/web/src/routes/admin/settings/security/+page.svelte` | Layout guard blocks non-admin users. Password change revokes other sessions. |

## Layout

- `apps/web/src/routes/admin/+layout.server.ts` checks the session, resolves the actor, and rejects missing or non-admin actors with 401 or 403.
- `apps/web/src/routes/admin/+layout.svelte` renders the sidebar, the top bar, and the breadcrumbs. It renders the sign-out action.
- The sidebar lists all groups from `docs/admin-pages.md` section 4. Live routes link. Later lanes show a Planned tag.
- The drawer replaces the sidebar below 768px. Tables become card lists below 768px in later lanes.
- Tokens come from `apps/web/src/app.css`. The page ground uses the subtle surface. Cards use the white surface. Primary actions use blue.

## Dashboard

- `apps/web/src/routes/admin/+page.server.ts` returns Phase A card data. Values stay empty until the People and Academics lanes connect live data.
- `apps/web/src/routes/admin/+page.svelte` shows the active term card and the account cards. It shows quick actions and later-phase cards as planned.
- The hero uses the real campus photo in one arch. No other arch appears on the page.

## Checks

- `bun run check` in `apps/web` passes.
- `bunx svelte-kit sync` generates route types before the check.
- Manual check at 1440px shows the sidebar. Manual check at 390px shows the drawer.
- A non-admin user gets 403 on `/admin`. A signed-out user returns to `/login`.
