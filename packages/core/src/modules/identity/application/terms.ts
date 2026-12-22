import type { AcknowledgementSnapshot } from "@core/modules/identity/domain/terms-policy";
import {
  buildTermsAcknowledgement,
  pendingTermsPolicy,
  termsHoldToken,
} from "@core/modules/identity/domain/terms-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { identityConflictError } from "./identity-errors";
import type { IdentityError } from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { TermsRepository } from "./ports/terms-repository";
import { inIdentityTransaction } from "./transaction";

export interface AcknowledgeTermsInput {
  readonly token: string;
  readonly actor: Actor;
  readonly requestId: string | null;
}

const termsChanged: Effect.Effect<never, IdentityError> = Effect.fail(
  identityConflictError("terms_changed")
);

export const termsAcknowledgement = Effect.fn("identity.termsAcknowledgement")(
  function* termsAcknowledgement(userId: string | null) {
    const repository = yield* TermsRepository;
    const snapshot: AcknowledgementSnapshot = yield* repository.load(userId);

    return buildTermsAcknowledgement(snapshot, userId);
  }
);

export const acknowledgeTerms = Effect.fn("identity.acknowledgeTerms")(
  function* acknowledgeTerms(input: AcknowledgeTermsInput) {
    const repository = yield* TermsRepository;

    const snapshot: AcknowledgementSnapshot = yield* repository.load(
      input.actor.userId
    );

    const pending = pendingTermsPolicy(snapshot);

    if (pending === null) {
      return yield* termsChanged;
    }

    const expected = termsHoldToken(
      input.actor.userId,
      pending.version,
      pending.effectiveAt
    );

    if (expected !== input.token) {
      return yield* termsChanged;
    }

    const accepted = yield* inIdentityTransaction(
      "could_not_record_terms_acceptance",
      Effect.gen(function* acceptTermsTransaction() {
        const outcome = yield* repository.accept({
          actorRole: input.actor.role,
          requestId: input.requestId,
          userId: input.actor.userId,
          version: pending.version,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_record_terms_acceptance"
        );

        return outcome.accepted;
      })
    );

    if (!accepted) {
      return yield* termsChanged;
    }

    return { version: pending.version };
  }
);
