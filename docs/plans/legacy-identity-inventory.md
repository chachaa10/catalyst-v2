---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Identity cutover inventory

Baseline `b9430e42`. Compare the [role map](../specification/DOMAIN_MODEL.md) with these storage and access paths before deployment.

| Surface | Baseline and cutover |
| --- | --- |
| [Accounts](../../packages/db/prisma/contract.prisma) | Each user has one UserRole. Pending invitations store their token hash and expiry on that user. Rename employer to company_representative and company_manager to auditor. Keep student, adviser and admin. |
| [Grants](../../packages/db/prisma/contract.prisma) | The unique role, resource and action key uses the same enum. Compare allowed and denied counts per mapped role against [policy defaults](../../packages/core/src/modules/identity/domain/permissions.ts). |
| [Ownership](../../packages/db/prisma/contract.prisma) | employer_user_id and active authorized company_representatives identify company members. assigned_manager_id identifies a school reviewer. Preserve claimants, reviewers, authors and all foreign keys. Never infer current authority from a past review. |
| [History](../../packages/db/prisma/contract.prisma) | ParticipantRole follows the role rename. Keep the original text in audit_logs.actor_role, previous values and notification payloads. Compare actor IDs, thread membership and message sender IDs before and after. |
| [Sessions](../../apps/web/src/hooks.server.ts) | Clear sessions for changed users and impersonators. Require a fresh sign-in. Rollback also revokes affected sessions. |
| [Routes](../../apps/web/src/lib/server/role-guard.ts) | Replace /employer, /company-manager and /sign-up/employer with /company-representative, /auditor and /sign-up/company-representative. Retire old paths. Check stored notification links and dispatched email separately. |

## Rehearsal

The Prisma 7 SQL rehearsal scripts were removed with the legacy migration chain. Use the Prisma 8 contract baseline and `hand-sql.sql` on an isolated database instead.

Before live cutover on an institution database, suspend writes and compare the same records on a populated copy. Resolve conflicting school assignments, duplicate current representatives, missing owners and disputed claims with the institution. Do not promote an unlinked account from historical activity. Reconcile counts and test old links before reopening access. The synthetic rehearsal and the mock-data cutover do not establish that live accounts have been reconciled.

## Preflight evidence

Run [the read-only preflight](../../packages/db/scripts/preflight-identity.sql) with psql on the suspended populated copy. It reports account roles, permission grants, pending invitations, participant roles, audit actor roles and affected sessions. It stops with named blockers for reviewer conflicts, ownership role conflicts, multiple ownership, duplicate active representatives, owner mismatch, missing owners, unlinked legacy employers and ambiguous pending claims. Ownership checks ignore unlinked representative rows with a null user. [The boundary integration test](../../apps/web/test/integration/identity-access-boundaries.integration.test.ts) runs the preflight on isolated schemas and checks clean inventory counts, each blocker and null-user placeholders.

### Populated mock copy evidence

The local `neondb` mock copy held 1 Admin, 14 Advisers, 507 students, 61 legacy employers, 25 grants per legacy employer role, 33 employer thread participants and 3 affected sessions. The first preflight reported `multiple_ownership` and `ambiguous_pending_claim`. The ownership blocker came from six active authorized representative placeholders with a null user and was fixed in the preflight query. Four pending claims named a claimant other than the company owner. All four were rejected with the Admin as reviewer and a recorded reason. The preflight then passed with no blockers. Applying `20261223000100_identity_roles` mapped 61 accounts to Company Representative, 25 grants to Company Representative, 25 grants to Auditor and 33 participant roles to Company Representative, and revoked all 3 affected sessions. Legacy role values and paths remain absent. Live institution accounts still require institution resolution before cutover.

## Production Admin

Restrict production seed credentials to school-authorized deployment operators. Verify the recipient and the mailbox out of band. Supply `SEED_ADMIN_EMAIL`, `SEED_ADMIN_GIVEN_NAME`, `SEED_ADMIN_SURNAME` and the recipient's Better Auth credential hash in `SEED_ADMIN_PASSWORD_HASH` through the deployment secret store. Run `bun run db:seed:minimum:prod` (`db:seed:prod` is an alias). Repeating the operation with the current address preserves credentials.

The production seed adds only the minimum reference data: the institution, 13 programs, requirements, skills, feature flags and system settings. It links the Admin to the seeded institution. The production seed clears existing public data before loading the minimum reference data. It skips approved or draft policy text, academic terms, sections, the development Adviser, scenario records, demo data and development credentials. The handover mode does not clear existing data.

For a handover, record school approval and set `ADMIN_HANDOVER_AUTHORIZATION` to its reference. Set `ADMIN_HANDOVER_FROM` to the current Admin slug. Set the four recipient variables to the new identity and a fresh hash. Run `bun run db:seed:minimum:prod -- --handover`. Clear the handover variables after use. The operator verifies approval outside Catalyst. The transaction checks the current slug, disables the previous account, revokes sessions, creates the successor and records the approval reference. The school must retain the corresponding approval record.
