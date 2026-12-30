import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository.js";
import { authorizeVerification } from "./transaction";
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
  if (input.actor.role !== "auditor") {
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
