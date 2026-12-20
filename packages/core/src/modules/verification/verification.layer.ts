import { Layer } from "effect";

import { RecruitmentReviewRepository } from "./application/ports/recruitment-review-repository";
import { VerificationRepository } from "./application/ports/verification-repository";
import { createPrismaRecruitmentReviewRepository } from "./persistence/prisma-recruitment-review-repository";
import { createPrismaVerificationRepository } from "./persistence/prisma-verification-repository";

export const VerificationLayer = Layer.mergeAll(
  Layer.succeed(
    VerificationRepository,
    VerificationRepository.of(createPrismaVerificationRepository())
  ),
  Layer.succeed(
    RecruitmentReviewRepository,
    RecruitmentReviewRepository.of(createPrismaRecruitmentReviewRepository())
  )
);
