# Identity module

Better Auth owns credentials and sessions. This slice owns the actor, role grants, and Terms policy. The school uses one active role per account.

Use this slice as the reference for the [project structure](../../../../../docs/project-structure.md) and [ADR 0002](../../../../../docs/adr/0002-six-layer-slices.md). Start at the [public facade](identity.public.ts). Follow the use case to its domain policy and port, then to its adapter. Keep contracts at the boundary. Export only what callers need.

Use [role assignment](application/assign-role.ts) as the reference for the command and audit path. See [permissions](domain/permissions.ts) for grants and the relevant owning module for record scope.
