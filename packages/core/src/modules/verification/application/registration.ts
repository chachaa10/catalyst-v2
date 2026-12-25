import {
  registrationDecisionSchema,
  resolveDuplicateSchema,
} from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { jpegRendition } from "./image-preview";
import type {
  RegistrationDecisionInput,
  RegistrationSubmissionInput,
} from "./ports/verification-workflow-repository";
import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import {
  inVerificationDatabaseTransaction,
  inVerificationTransaction,
} from "./transaction";
import { verificationDatabaseError } from "./verification-errors";

export {
  proposalLabels,
  registrationFieldKeys,
  registrationLabels,
  rejectionCategories,
} from "./registration-labels";

const nowDate = DateTime.nowAsDate;

export const businessPreview = (value: string) =>
  value.length > 1_600_000 ? Effect.succeed("") : jpegRendition(value);

export interface ResolveDuplicateInput {
  candidateCompanyId: string;
  reason?: string | undefined;
  reference: string;
  status: "confirmed" | "dismissed";
}

export const proposalHistory = Effect.fn("registration.proposalHistory")(
  function* proposalHistory(actor: Actor, reference: string) {
    const repository = yield* VerificationWorkflowRepository;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_request",
      repository.proposalHistory(actor, reference)
    );
  }
);

export const withdrawProposal = Effect.fn("registration.withdrawProposal")(
  function* withdrawProposal(applicantId: bigint, reference: string) {
    const repository = yield* VerificationWorkflowRepository;

    yield* inVerificationDatabaseTransaction(
      "could_not_complete_the_action",
      repository.withdrawProposal({ applicantId, reference })
    );
  }
);

export const enqueueProposal = Effect.fn("registration.enqueueProposal")(
  function* enqueueProposal(
    actor: Actor,
    reference: string,
    companyId: bigint,
    business: string
  ) {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.enqueueProposal({
        actor,
        business,
        companyId,
        now,
        reference,
      })
    );
  }
);

export const registrationDesk = Effect.fn("registration.desk")(
  function* registrationDesk(actor: Actor, query?: string) {
    const repository = yield* VerificationWorkflowRepository;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_requests",
      repository.registrationDesk(actor, query ?? "")
    );
  }
);

export const saveRegistration = Effect.fn("registration.save")(
  function* saveRegistration(actor: Actor, input: RegistrationSubmissionInput) {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.saveRegistration({ actor, input, now })
    );
  }
);

export const registrationReview = Effect.fn("registration.review")(
  function* registrationReview(actor: Actor, reference: string) {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_request",
      repository.registrationReview(actor, reference, now)
    );
  }
);

export const resolveDuplicate = Effect.fn("verification.resolveDuplicate")(
  function* resolveDuplicate(actor: Actor, input: ResolveDuplicateInput) {
    const command = yield* Schema.decodeEffect(resolveDuplicateSchema)(input);
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.resolveDuplicate({
        actor,
        candidateCompanyId: command.candidateCompanyId,
        now,
        reason: command.reason,
        reference: command.reference,
        status: command.status,
      })
    );
  }
);

export const registrationPreview = Effect.fn("registration.preview")(
  function* registrationPreview(
    actor: Actor,
    reference: string,
    revision: number,
    item: string
  ) {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_evidence_file",
      repository.registrationPreview({
        actor,
        item,
        now,
        reference,
        revision,
      })
    );
  }
);

export const decideRegistration = Effect.fn("registration.decide")(
  function* decideRegistration(actor: Actor, input: RegistrationDecisionInput) {
    const command = yield* Schema.decodeEffect(registrationDecisionSchema)(
      input
    ).pipe(
      Effect.mapError((cause) =>
        verificationDatabaseError("could_not_complete_the_action", cause)
      )
    );

    const repository = yield* VerificationWorkflowRepository;
    const now = yield* nowDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.decideRegistration({ actor, input: command, now })
    );
  }
);
