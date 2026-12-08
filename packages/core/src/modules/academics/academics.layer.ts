import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { AcademicsRepository } from "./application/ports/academics-repository";
import { createPrismaAcademicsRepository } from "./persistence/prisma-academics-repository";

export const AcademicsLayer = Layer.effect(
  AcademicsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return AcademicsRepository.of(createPrismaAcademicsRepository(db));
  })
);
