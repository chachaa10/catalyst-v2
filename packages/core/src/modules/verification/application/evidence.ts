import { completeEvidenceRestoration } from "@core/modules/organizations/organizations.public";
import {
  evidenceComplianceSchema,
  evidenceDecisionSchema,
  evidenceRuleSchema,
  evidenceSubmissionSchema,
} from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option, Schema } from "effect";

import type {
  EvidenceComplianceInput,
  EvidenceDecisionInput,
  EvidenceRuleInput,
  EvidenceSubmissionInput,
} from "./ports/evidence-workflow-repository";
import { EvidenceWorkflowRepository } from "./ports/evidence-workflow-repository";
import {
  inVerificationDatabaseTransaction,
  inVerificationTransaction,
} from "./transaction";
import { verificationDatabaseError } from "./verification-errors";

export { attachEvidenceForNewCompany } from "./legacy-workflow-support";

export type {
  EvidenceComplianceInput,
  EvidenceDecisionInput,
  EvidenceDecisionResult,
  EvidenceRuleInput,
  EvidenceSubmissionInput,
} from "./ports/evidence-workflow-repository";

export const evidenceDesk = Effect.fn("evidence.desk")(function* evidenceDesk(
  actor: Actor
) {
  const repository = yield* EvidenceWorkflowRepository;
  const now = yield* DateTime.nowAsDate;

  return yield* inVerificationDatabaseTransaction(
    "could_not_read_the_requests",
    repository.evidenceDesk({ actor, now })
  );
});

export const evidenceReview = Effect.fn("evidence.review")(
  function* evidenceReview(actor: Actor, reference: string) {
    const repository = yield* EvidenceWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_request",
      repository.evidenceReview({ actor, now, reference })
    );
  }
);

export const defineEvidenceRule = Effect.fn("evidence.defineRule")(
  function* defineEvidenceRule(actor: Actor, input: EvidenceRuleInput) {
    const parsed = Schema.decodeUnknownOption(evidenceRuleSchema)(input);

    if (Option.isNone(parsed)) {
      return null;
    }

    const repository = yield* EvidenceWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.defineEvidenceRule({ actor, input: parsed.value, now })
    );
  }
);

export const requestEvidenceCompliance = Effect.fn(
  "evidence.requestCompliance"
)(function* requestEvidenceCompliance(
  actor: Actor,
  input: EvidenceComplianceInput
) {
  const parsed = Schema.decodeOption(evidenceComplianceSchema)(input);

  if (Option.isNone(parsed)) {
    return null;
  }

  const repository = yield* EvidenceWorkflowRepository;
  const now = yield* DateTime.nowAsDate;

  return yield* inVerificationTransaction(
    "could_not_complete_the_action",
    repository.requestEvidenceCompliance({ actor, input: parsed.value, now })
  );
});

export const submitEvidence = Effect.fn("evidence.submit")(
  function* submitEvidence(actor: Actor, input: EvidenceSubmissionInput) {
    const parsed = Schema.decodeOption(evidenceSubmissionSchema)(input);

    if (Option.isNone(parsed)) {
      return null;
    }

    const repository = yield* EvidenceWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.submitEvidence({ actor, input: parsed.value, now })
    );
  }
);

export const decideEvidence = Effect.fn("evidence.decide")(
  function* decideEvidence(actor: Actor, input: EvidenceDecisionInput) {
    const parsed = Schema.decodeOption(evidenceDecisionSchema)(input);

    if (Option.isNone(parsed)) {
      return null;
    }

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      Effect.gen(function* decideEvidenceWorkflow() {
        const repository = yield* EvidenceWorkflowRepository;
        const now = yield* DateTime.nowAsDate;

        const result = yield* repository.decideEvidence({
          actor,
          input: parsed.value,
          now,
        });

        const restoration = result.value?.restoration ?? null;

        if (restoration !== null) {
          yield* completeEvidenceRestoration({
            actor,
            companyId: restoration.companyId,
          }).pipe(
            Effect.mapError((cause) =>
              verificationDatabaseError("could_not_complete_the_action", cause)
            )
          );
        }

        return {
          auditEvents: result.auditEvents,
          noticeEvents: result.noticeEvents,
          value: result.value?.decision ?? null,
        };
      })
    );
  }
);

export const evidencePreview = Effect.fn("evidence.preview")(
  function* evidencePreview(actor: Actor, reference: string, revision: number) {
    const repository = yield* EvidenceWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_evidence_file",
      repository.evidencePreview({ actor, now, reference, revision })
    );
  }
);
