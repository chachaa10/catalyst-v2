import { Layer } from "effect";

import { RecruitmentReviewRepository } from "./application/ports/recruitment-review-repository";
import { VerificationRepository } from "./application/ports/verification-repository";
import { VerificationWorkflowRepository } from "./application/ports/verification-workflow-repository";
import { createPrismaRecruitmentReviewRepository } from "./persistence/prisma-recruitment-review-repository";
import { createPrismaVerificationRepository } from "./persistence/prisma-verification-repository";
import { createPrismaVerificationWorkflowRepository } from "./persistence/prisma-verification-workflow-repository";

export const VerificationLayer = Layer.mergeAll(
  Layer.succeed(
    VerificationRepository,
    VerificationRepository.of(createPrismaVerificationRepository())
  ),
  Layer.succeed(
    VerificationWorkflowRepository,
    VerificationWorkflowRepository.of(
      createPrismaVerificationWorkflowRepository()
    )
  ),
  Layer.succeed(
    RecruitmentReviewRepository,
    RecruitmentReviewRepository.of(createPrismaRecruitmentReviewRepository())
  )
);
