# Admin lane: companies and placements

This lane covers company accounts, employer memberships, MOAs, verification cases, the approvals inbox, and placements.

## Routes

- `/admin/companies` lists companies with search and status filters. Each row links to the detail page.
- `/admin/companies/[id]` shows status, rejection and suspension reasons, and the decide form. Decisions: approve, reject, suspend, and reinstate. Reject, suspend, and reinstate need a reason.
- `/admin/memberships` lists memberships with search and status filters. Each pending row shows approve and revoke buttons plus a reason field.
- `/admin/moas` lists MOAs with search and status filters. Each row links to the detail page.
- `/admin/moas/[id]` shows status and the rejection reason plus the approve and reject form. Reject needs a reason.
- `/admin/verification` lists accreditation cases with search and status filters. Each row links to the detail page.
- `/admin/verification/[id]` shows the case and the reopen form for rejected cases. Reopen returns the case to submitted and keeps the actor and time.
- `/admin/approvals` is the inbox. It shows pending companies, pending memberships, pending MOAs, and rejected cases.
- `/admin/placements` lists placements with search and status filters. Each row links to the detail page.
- `/admin/placements/[id]` shows status, completion state, approved hours against course minutes, and evaluations. Actions: end placement, reopen a submitted evaluation, and override completion. Override needs an employer evaluation first. Every action needs a reason.

## Checks

- The admin layout guard loads the actor and blocks other roles with a 403.
- Each server action rechecks the admin role through the use case layer.
- Each decision writes an audit row in the same database transaction.
- Run `bun run check` in `apps/web`. Note that `svelte-kit sync` needs the varlock env values present, so dummy values work for a type check only.
