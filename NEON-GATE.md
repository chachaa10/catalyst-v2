# Neon Auth verification endpoint consumer gate

Issue: [#62](https://github.com/chachaa10/catalyst-v2/issues/62), sub-issue of #49.

## Question

Does any in-repo consumer call `POST /api/neon/auth`, the endpoint that verified a Neon Auth JWT and returned its claims?

## Answer

No in-repo consumer was found. The in-repo search gate passes, but the external deployed-consumer gate stays open. No application code calls the endpoint and no code imports its verifier. Only plans and a generated checklist name the file path.

## Evidence

Searches covered the whole checkout. Patterns included `api/neon/auth`, `neon/auth`, `verifyNeonAuthToken`, `createRemoteJWKSet`, `jwtVerify`, `NEON_AUTH`, `JWKS`, and literal fetches to `/api/neon`.

| Finding | Location | Consumer? |
| --- | --- | --- |
| The endpoint handler | `apps/web/src/routes/api/neon/auth/+server.ts` (deleted) | No. It is the producer. |
| The JWT verifier | `apps/web/src/lib/neon.server.ts` (`verifyNeonAuthToken`, deleted) | No. Only the deleted endpoint imported it. |
| Env settings | `apps/web/.env.schema`, `.github/ci.env` | No. Only the verifier and the health flag read them. |
| Health flag | `apps/web/src/routes/api/neon/health/+server.ts` | No. It only reported whether the two settings were set. |
| Plan checklist | `GOAL.md` | No. It describes the retirement task. |
| Generated SvelteKit 3 checklist | `apps/web/MIGRATION_TASKS.md` | No. It lists the file for a deprecated-helper review. |
| Data inventory | `docs/web-data-inventory.md` | No. It grouped the endpoint with other Neon handlers. |

There is no browser call, server call, job, test, script, or webhook that targets the endpoint. No client code fetches any `/api/neon` route. Better Auth owns session and credential flows. It does not call this endpoint.

## Decision

Retire the endpoint and the JWT verifier. Remove the two Neon Auth env settings, the CI placeholders, and the health flag. Remove `jose` from `apps/web/package.json`. Keep Better Auth sessions and the AI gateway, functions, object storage, and realtime integrations unchanged.

Do not replace verification with unverified token decoding. No consumer needs a replacement. If a consumer appears later, any replacement needs signature, issuer, and audience verification before it returns claims.

## Qualification

This gate covers the in-repo code in this checkout. The local 404 check proves
retirement in this build, not the absence of deployed consumers. It cannot
establish whether an external deployed client calls the public URL. The
external consumer gate stays open.
[API boundary checks](apps/web/test/e2e/api-boundary.e2e.ts) verify that the
retired endpoint returns 404 locally.
