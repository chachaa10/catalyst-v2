import {
  authorityDecisionSchema,
  authorityEmailVerificationSchema,
  authorityRequestSchema,
} from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option, Schema } from "effect";

import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import {
  inVerificationDatabaseTransaction,
  inVerificationTransaction,
} from "./transaction";

export const authorityDesk = Effect.fn("authority.desk")(
  function* authorityDesk(actor: Actor, search?: string) {
    const repository = yield* VerificationWorkflowRepository;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_requests",
      repository.authorityDesk(actor, search)
    );
  }
);

export const issueAuthorityEmail = Effect.fn("authority.issueEmail")(
  function* issueAuthorityEmail(actor: Actor, address: string) {
    const decoded = Schema.decodeOption(authorityEmailVerificationSchema)({
      address,
    });

    if (Option.isNone(decoded)) {
      return null;
    }

    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.issueAuthorityEmail(actor, decoded.value.address, now)
    );
  }
);

export const requestAuthority = Effect.fn("authority.request")(
  function* requestAuthority(actor: Actor, input: Record<string, string>) {
    const decoded = Schema.decodeUnknownOption(authorityRequestSchema)(input);

    if (Option.isNone(decoded)) {
      return null;
    }

    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.requestAuthority({ actor, input: decoded.value, now })
    );
  }
);

export const authorityReview = Effect.fn("authority.review")(
  function* authorityReview(actor: Actor, reference: string) {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_request",
      repository.authorityReview({ actor, now, reference })
    );
  }
);

export const decideAuthority = Effect.fn("authority.decide")(
  function* decideAuthority(
    actor: Actor,
    reference: string,
    action: "approve" | "reject",
    text: string,
    category?: string
  ) {
    const payload =
      category === undefined
        ? { decision: action, reason: text, reference }
        : { category, decision: action, reason: text, reference };

    const decoded = Schema.decodeOption(authorityDecisionSchema)(payload);

    if (Option.isNone(decoded)) {
      return false;
    }

    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.decideAuthority({
        action: decoded.value.decision,
        actor,
        category: decoded.value.category,
        now,
        reason: decoded.value.reason,
        reference: decoded.value.reference,
      })
    );
  }
);

export type { AuthorityDeskHost } from "./ports/verification-workflow-repository";
