import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { AcademicsRepository } from "./application/ports/academics-repository";
import { createPrismaAcademicsRepository } from "./persistence/prisma-academics-repository";

export const AcademicsRepositoryLive = Layer.effect(
  AcademicsRepository,
  Effect.gen(function* AcademicsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return AcademicsRepository.of(createPrismaAcademicsRepository(db));
  })
);

export const AcademicsLayer = AcademicsRepositoryLive;
