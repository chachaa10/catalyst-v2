import type { Actor } from "@core/shared/actor";
import { notFoundError, validationError } from "@core/shared/errors";
import { isNumericId } from "@core/shared/keys";
import { Effect } from "effect";

import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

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
      return yield* notFoundError("Account not found.");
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
      return yield* validationError("Sign in again to manage your sessions.");
    }

    if (!isNumericId(sessionId)) {
      return yield* validationError("Choose a session to sign out.");
    }

    const repository = yield* IdentityRepository;

    return yield* repository.revokeAccountSession({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      currentSessionToken: input.currentSessionToken,
      now: input.now,
      sessionId,
    });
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
    return yield* validationError("Sign in again to manage your sessions.");
  }

  const repository = yield* IdentityRepository;

  return yield* repository.revokeOtherAccountSessions({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    currentSessionToken: input.currentSessionToken,
  });
});
