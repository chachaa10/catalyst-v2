import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository.js";
import {
  authorizeVerification,
  inVerificationTransaction,
} from "./transaction";
import {
  verificationForbiddenError,
  verificationNotFoundError,
} from "./verification-errors";

export const readCompanyManagerReviewDetail = Effect.fn(
  "verification.readCompanyManagerReviewDetail"
)(function* readCompanyManagerReviewDetail(input: {
  actor: Actor;
  requestId: string;
}) {
  if (input.actor.role !== "company_manager") {
    return yield* verificationForbiddenError(
      "only_the_company_manager_can_read_the_review_evidence"
    );
  }

  yield* authorizeVerification({
    action: "read",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  const repository = yield* RecruitmentReviewRepository;

  const detail = yield* repository.readCompanyManagerDetail({
    company_managerId: input.actor.userId,
    requestId: input.requestId,
  });

  if (!detail) {
    return yield* verificationNotFoundError(
      "the_review_request_is_not_available"
    );
  }

  return detail;
});

export const readCompanyManagerReviewEvidence = Effect.fn(
  "verification.readCompanyManagerReviewEvidence"
)(function* readCompanyManagerReviewEvidence(input: {
  actor: Actor;
  documentId: string;
  requestId: string;
}) {
  if (input.actor.role !== "company_manager") {
    return yield* verificationForbiddenError(
      "only_the_company_manager_can_read_the_review_evidence"
    );
  }

  yield* authorizeVerification({
    action: "read",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  yield* authorizeVerification({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  const repository = yield* RecruitmentReviewRepository;

  const document = yield* inVerificationTransaction(
    "could_not_read_the_evidence_file",
    repository.readCompanyManagerEvidence({
      company_managerId: input.actor.userId,
      documentId: input.documentId,
      requestId: input.requestId,
    })
  );

  if (!document) {
    return yield* verificationNotFoundError(
      "the_evidence_file_is_not_available"
    );
  }

  return document;
});
