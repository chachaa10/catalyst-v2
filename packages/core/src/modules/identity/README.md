# Identity module

The identity module owns role grants. Better Auth owns credentials and sessions. This module maps a user to one or more scoped roles.

## Role scope

| Role     | Allowed scope          |
| -------- | ---------------------- |
| Student  | Program                |
| Employer | Company                |
| Auditor  | Institution or program |
| Adviser  | Cohort                 |
| Admin    | Global                 |

The global scope has no scope id. Every other role needs a scope id.

## Layers

| Layer | File | Responsibility |
| --- | --- | --- |
| Domain | `domain/role-assignment.ts` | Role assignment model and grant key |
| Domain | `domain/role-policy.ts` | Role and scope rules |
| Application | `application/get-actor.ts` | Resolve the active actor for a user |
| Application | `application/assign-role.ts` | Assign a scoped role |
| Application | `application/ports/identity-repository.ts` | Repository port and service tag |
| Persistence | `persistence/prisma-identity-repository.ts` | Prisma adapter and audit transaction |
| Contract | `identity.contract.ts` | Zod schemas for inputs and actors |
| Public | `identity.public.ts` | Module facade for other modules and transport |
| Layer | `identity.layer.ts` | Wire the repository into the Effect layer |

## Public API

- `getActor({ userId })` returns the latest active `Actor` or `null`.
- `assignRole(input)` returns the new `RoleAssignment`.
- `validateRoleScope(role, scopeType, scopeId)` returns an error or `null`.
- `actorSchema`, `assignRoleSchema`, `roleSchema`, and `scopeTypeSchema` validate transport input.

## Assign role flow

1. The use case needs an admin actor.
2. The use case validates the role and scope pair.
3. The use case checks that the user exists.
4. The use case rejects an active grant with the same role, scope type, scope id, and user.
5. The adapter inserts the role row and the `identity.role.assign` audit row in one transaction.

## Add a use case

1. Add input and output schemas to `identity.contract.ts`.
2. Add the use case in `application/`.
3. Add a port method when data access changes.
4. Implement the port method in the Prisma adapter.
5. Export the use case from `identity.public.ts`.
6. Add tests for the policy, the use case, and the transaction.

## Known gaps

- No bootstrap path for the first admin. `assignRole` needs an existing admin.
- No foreign key from `user_role_assignment` to `user`.
- No partial unique index on active grants. Concurrent requests can create duplicates.
- The active actor is the latest grant. The UI cannot switch roles or scopes.
- No tests cover this module yet.
