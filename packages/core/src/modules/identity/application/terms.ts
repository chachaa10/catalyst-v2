import {
  buildTermsAcknowledgement,
  termsHoldToken,
} from "@core/modules/identity/domain/terms-policy";
import type { Actor } from "@core/shared/actor";
import { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { TermsRepository } from "./ports/terms-repository";

export interface AcknowledgeTermsInput {
  readonly token: string;
  readonly actor: Actor;
  readonly requestId: string | null;
}

const termsChanged: Effect.Effect<never, AppError> = Effect.fail(
  new AppError({
    code: "CONFLICT",
    message: "The Terms changed. Read the current Terms.",
  })
);

export const termsAcknowledgement = Effect.fn("identity.termsAcknowledgement")(
  function* termsAcknowledgement(userId: string | null) {
    const repository = yield* TermsRepository;
    const snapshot = yield* repository.load(userId);

    return buildTermsAcknowledgement(snapshot, userId);
  }
);

export const acknowledgeTerms = Effect.fn("identity.acknowledgeTerms")(
  function* acknowledgeTerms(input: AcknowledgeTermsInput) {
    const repository = yield* TermsRepository;
    const snapshot = yield* repository.load(input.actor.userId);
    const { effective } = snapshot;

    if (effective === null) {
      return yield* termsChanged;
    }

    const expected = termsHoldToken(
      input.actor.userId,
      effective.version,
      effective.effectiveAt
    );

    if (expected !== input.token) {
      return yield* termsChanged;
    }

    const accepted = yield* repository.accept({
      actorRole: input.actor.role,
      requestId: input.requestId,
      userId: input.actor.userId,
      version: effective.version,
    });

    if (!accepted) {
      return yield* termsChanged;
    }

    return { version: effective.version };
  }
);
