import { createHash } from "node:crypto";

import {
  generateTemporaryPassword,
  isPasswordValid,
} from "@catalyst-v2/auth/password-policy";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { hashPassword } from "@core/shared/password-hash";
import { DateTime, Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityDatabaseError,
  identityForbiddenError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

const reason = "could_not_change_the_account";
const challengePrefix = "assisted-recovery:";
const resetPasswordPrefix = "reset-password:";
const recoveryLink = "/reset-password?assisted=1";
const recoverySubject = "Replace your temporary Catalyst password";

const identifierFor = (password: string) =>
  challengePrefix + createHash("sha256").update(password).digest("hex");

const recoveryText = (temporaryPassword: string) =>
  `Your school started account recovery. Open ${recoveryLink} and enter this temporary password within 15 minutes:\n\n${temporaryPassword}\n\nChoose a permanent password before signing in. If you did not request help, contact your school.`;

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
        const repository = yield* IdentityRepository;
        const admin = yield* repository.findRecoveryAdmin(input.actor.userId);

        if (!admin) {
          return null;
        }

        const target = yield* repository.findRecoveryTarget({
          email,
          institutionId: admin.institutionId,
        });

        if (!target) {
          return null;
        }

        yield* repository.storeRecoveryChallenge({
          createdAt: now,
          expiresAt: DateTime.toDateUtc(
            DateTime.makeUnsafe(now.getTime() + 900_000)
          ),
          identifier: identifierFor(temporaryPassword),
          previousIdentifierPrefix: challengePrefix,
          userId: target.id,
        });

        yield* repository.enqueueRecoveryEmail({
          email: target.email,
          link: recoveryLink,
          subject: recoverySubject,
          temporaryPassword,
          text: recoveryText(temporaryPassword),
          userId: target.id,
        });

        yield* recordIdentityAudits(
          [
            {
              action: "identity.recovery.issue",
              actorId: input.actor.userId,
              actorRole: "admin",
              targetType: "user",
              targetId: String(target.id),
              outcome: "done",
            },
          ],
          reason
        );

        return { email: target.email, temporaryPassword };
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
      const repository = yield* IdentityRepository;

      const match = yield* repository.findRecoveryChallenge({
        identifier,
        now,
      });

      if (!match) {
        return false;
      }

      const userId = toBigIntId(match.value);

      if (userId === null) {
        return false;
      }

      const passwordHash = yield* Effect.tryPromise({
        catch: databaseFailure,
        try: async () => await hashPassword(input.password),
      });

      const target = yield* repository.replaceRecoveryCredential({
        challengeId: match.id,
        createdAt: match.createdAt,
        identifier,
        now,
        passwordHash,
        resetPasswordPrefix,
        userId,
      });

      if (!target) {
        return false;
      }

      yield* recordIdentityAudits(
        [
          {
            action: "identity.recovery.complete",
            actorId: String(target.id),
            actorRole: target.role,
            targetType: "user",
            targetId: String(target.id),
            outcome: "done",
          },
        ],
        reason
      );

      return true;
    })
  );
});
