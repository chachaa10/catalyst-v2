import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { RecruitmentReviewRepository } from "./application/ports/recruitment-review-repository";
import { VerificationRepository } from "./application/ports/verification-repository";
import { createPrismaRecruitmentReviewRepository } from "./persistence/prisma-recruitment-review-repository";
import { createPrismaVerificationRepository } from "./persistence/prisma-verification-repository";

export const VerificationRepositoryLive = Layer.effect(
  VerificationRepository,
  Effect.gen(function* VerificationRepositoryLive() {
    const { db } = yield* DatabaseService;

    return VerificationRepository.of(createPrismaVerificationRepository(db));
  })
);

export const RecruitmentReviewRepositoryLive = Layer.effect(
  RecruitmentReviewRepository,
  Effect.gen(function* RecruitmentReviewRepositoryLive() {
    const { db } = yield* DatabaseService;

    return RecruitmentReviewRepository.of(
      createPrismaRecruitmentReviewRepository(db)
    );
  })
);

export const VerificationLayer = Layer.mergeAll(
  VerificationRepositoryLive,
  RecruitmentReviewRepositoryLive
);
