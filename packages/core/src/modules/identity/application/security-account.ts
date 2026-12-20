import type { Actor } from "@core/shared/actor";
import { isNumericId } from "@core/shared/keys";
import { Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityNotFoundError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

export const readAccountSecurity = Effect.fn("identity.readAccountSecurity")(
  function* readAccountSecurity(input: {
    actor: Actor;
    currentSessionToken: string;
    now: Date;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* IdentityRepository;

    const view = yield* repository.getAccountSecurity({
      currentSessionToken: input.currentSessionToken,
      now: input.now,
      userId: input.actor.userId,
    });

    if (view === null) {
      return yield* identityNotFoundError("account_not_found");
    }

    return view;
  }
);

export const revokeAccountSession = Effect.fn("identity.revokeAccountSession")(
  function* revokeAccountSession(input: {
    actor: Actor;
    currentSessionToken: string;
    now: Date;
    sessionId: string;
  }) {
    const sessionId = input.sessionId.trim();

    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetId: sessionId.length > 0 ? sessionId : null,
      targetType: "user",
    });

    if (input.currentSessionToken.length === 0) {
      return yield* identityValidationError(
        "sign_in_again_to_manage_your_sessions"
      );
    }

    if (!isNumericId(sessionId)) {
      return yield* identityValidationError("choose_a_session_to_sign_out");
    }

    const repository = yield* IdentityRepository;

    return yield* inIdentityTransaction(
      "could_not_sign_out_the_session",
      Effect.gen(function* revokeAccountSessionTransaction() {
        const outcome = yield* repository.revokeAccountSession({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          currentSessionToken: input.currentSessionToken,
          now: input.now,
          sessionId,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_sign_out_the_session"
        );

        return outcome.revocation;
      })
    );
  }
);

export const revokeOtherAccountSessions = Effect.fn(
  "identity.revokeOtherAccountSessions"
)(function* revokeOtherAccountSessions(input: {
  actor: Actor;
  currentSessionToken: string;
  now: Date;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetType: "user",
  });

  if (input.currentSessionToken.length === 0) {
    return yield* identityValidationError(
      "sign_in_again_to_manage_your_sessions"
    );
  }

  const repository = yield* IdentityRepository;

  return yield* inIdentityTransaction(
    "could_not_sign_out_the_other_sessions",
    Effect.gen(function* revokeOtherAccountSessionsTransaction() {
      const outcome = yield* repository.revokeOtherAccountSessions({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        currentSessionToken: input.currentSessionToken,
      });

      yield* recordIdentityAudits(
        outcome.auditEvents,
        "could_not_sign_out_the_other_sessions"
      );

      return outcome.revocation;
    })
  );
});
