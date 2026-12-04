import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository";

export const readAuditorReviewDetail = Effect.fn(
  "verification.readAuditorReviewDetail"
)(function* readAuditorReviewDetail(input: {
  actor: Actor;
  requestId: string;
}) {
  if (input.actor.role !== "auditor") {
    return yield* forbiddenError(
      "Only the Company Auditor can read the review evidence."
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

  const detail = yield* repository.readAuditorDetail({
    auditorId: input.actor.userId,
    requestId: input.requestId,
  });

  if (!detail) {
    return yield* notFoundError("The review request is not available.");
  }

  return detail;
});

export const readAuditorReviewEvidence = Effect.fn(
  "verification.readAuditorReviewEvidence"
)(function* readAuditorReviewEvidence(input: {
  actor: Actor;
  documentId: string;
  requestId: string;
}) {
  if (input.actor.role !== "auditor") {
    return yield* forbiddenError(
      "Only the Company Auditor can read the review evidence."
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

  const document = yield* repository.readAuditorEvidence({
    auditorId: input.actor.userId,
    documentId: input.documentId,
    requestId: input.requestId,
  });

  if (!document) {
    return yield* notFoundError("The evidence file is not available.");
  }

  return document;
});
