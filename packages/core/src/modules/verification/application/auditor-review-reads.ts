import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository.js";

export const readCompanyManagerReviewDetail = Effect.fn(
  "verification.readCompanyManagerReviewDetail"
)(function* readCompanyManagerReviewDetail(input: {
  actor: Actor;
  requestId: string;
}) {
  if (input.actor.role !== "company_manager") {
    return yield* forbiddenError(
      "Only the Company Manager can read the review evidence."
    );
  }

  yield* authorize({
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
    return yield* notFoundError("The review request is not available.");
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
    return yield* forbiddenError(
      "Only the Company Manager can read the review evidence."
    );
  }

  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  yield* authorize({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  const repository = yield* RecruitmentReviewRepository;

  const document = yield* repository.readCompanyManagerEvidence({
    company_managerId: input.actor.userId,
    documentId: input.documentId,
    requestId: input.requestId,
  });

  if (!document) {
    return yield* notFoundError("The evidence file is not available.");
  }

  return document;
});
