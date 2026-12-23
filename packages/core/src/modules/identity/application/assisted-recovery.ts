import { createHash } from "node:crypto";

import {
  generateTemporaryPassword,
  isPasswordValid,
} from "@catalyst-v2/auth/password-policy";
import type { Actor } from "@core/shared/actor";
import { hashPassword } from "@core/shared/password-hash";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityDatabaseError,
  identityForbiddenError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { inIdentityTransaction } from "./transaction";

const reason = "could_not_change_the_account";
const prefix = "assisted-recovery:";

const identifierFor = (password: string) =>
  prefix + createHash("sha256").update(password).digest("hex");

const eligible = {
  archivedAt: null,
  banned: false,
  emailVerified: true,
  status: "active" as const,
  role: { in: ["student" as const, "adviser" as const, "auditor" as const] },
};

const databaseFailure = (cause: unknown) =>
  identityDatabaseError(reason, cause);

export const issueRecovery = Effect.fn("identity.issueRecovery")(
  function* issueRecovery(input: { actor: Actor; email: string }) {
    if (input.actor.role !== "admin") {
      return yield* identityForbiddenError("action_not_allowed");
    }

    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });

    const temporaryPassword = generateTemporaryPassword(24);
    const email = input.email.trim().toLowerCase();

    return yield* inIdentityTransaction(
      reason,
      Effect.gen(function* issue() {
        const now = yield* DateTime.nowAsDate;

        const user = yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: databaseFailure,
            try: async () => {
              const admin = await db.user.findFirst({
                where: {
                  id: BigInt(input.actor.userId),
                  role: "admin",
                  status: "active",
                  archivedAt: null,
                  banned: false,
                },
                select: { institutionId: true },
              });

              if (!admin) {
                return null;
              }

              const target = await db.user.findFirst({
                where: {
                  ...eligible,
                  email,
                  AND:
                    admin.institutionId === null
                      ? []
                      : [{ institutionId: admin.institutionId }],
                  accounts: { some: { providerId: "credential" } },
                },
                select: { id: true, email: true },
              });

              if (!target) {
                return null;
              }

              const value = String(target.id);
              await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('assisted-recovery'),hashtext(${value}))`;
              await db.verification.deleteMany({
                where: { identifier: { startsWith: prefix }, value },
              });
              await db.verification.create({
                data: {
                  identifier: identifierFor(temporaryPassword),
                  value,
                  createdAt: now,
                  expiresAt: DateTime.toDateUtc(
                    DateTime.makeUnsafe(now.getTime() + 900_000)
                  ),
                },
              });

              return target;
            },
          })
        );

        if (!user) {
          return null;
        }

        yield* recordIdentityAudits(
          [
            {
              action: "identity.recovery.issue",
              actorId: input.actor.userId,
              actorRole: "admin",
              targetType: "user",
              targetId: String(user.id),
              outcome: "done",
            },
          ],
          reason
        );

        return { email: user.email, temporaryPassword };
      })
    );
  }
);

export const replaceRecoveryPassword = Effect.fn(
  "identity.replaceRecoveryPassword"
)(function* replaceRecoveryPassword(input: {
  temporaryPassword: string;
  password: string;
}) {
  if (
    input.temporaryPassword.length !== 24 ||
    input.password === input.temporaryPassword ||
    !isPasswordValid(input.password)
  ) {
    return false;
  }

  const identifier = identifierFor(input.temporaryPassword);

  return yield* inIdentityTransaction(
    reason,
    Effect.gen(function* replace() {
      const now = yield* DateTime.nowAsDate;

      const user = yield* withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: databaseFailure,
          try: async () => {
            const match = await db.verification.findFirst({
              where: { identifier, expiresAt: { gt: now } },
            });

            if (!match) {
              return null;
            }

            const id = BigInt(match.value);

            const target = await db.user.findFirst({
              where: { ...eligible, id },
              select: { id: true, role: true },
            });

            const consumed = await db.verification.deleteMany({
              where: { id: match.id, identifier, expiresAt: { gt: now } },
            });

            if (!target || !consumed.count) {
              return null;
            }

            const changed = await db.account.updateMany({
              where: {
                userId: id,
                providerId: "credential",
                updatedAt: { lte: match.createdAt },
              },
              data: { password: await hashPassword(input.password) },
            });

            if (!changed.count) {
              return null;
            }

            await db.session.deleteMany({
              where: { OR: [{ userId: id }, { impersonatedById: id }] },
            });
            await db.verification.deleteMany({
              where: {
                identifier: { startsWith: "reset-password:" },
                value: match.value,
              },
            });
            await db.user.update({
              where: { id },
              data: { mustChangePassword: false },
            });

            return target;
          },
        })
      );

      if (!user) {
        return false;
      }

      yield* recordIdentityAudits(
        [
          {
            action: "identity.recovery.complete",
            actorId: String(user.id),
            actorRole: user.role,
            targetType: "user",
            targetId: String(user.id),
            outcome: "done",
          },
        ],
        reason
      );

      return true;
    })
  );
});
