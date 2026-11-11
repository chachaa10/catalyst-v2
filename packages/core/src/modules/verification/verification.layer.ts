import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { VerificationRepository } from "./application/ports/verification-repository";
import { createPrismaVerificationRepository } from "./persistence/prisma-verification-repository";

export const VerificationRepositoryLive = Layer.effect(
  VerificationRepository,
  Effect.gen(function* VerificationRepositoryLive() {
    const { db } = yield* DatabaseService;
    return VerificationRepository.of(createPrismaVerificationRepository(db));
  })
);

export const VerificationLayer = VerificationRepositoryLive;
