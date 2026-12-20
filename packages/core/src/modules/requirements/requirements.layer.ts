import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { StudentRequirementsRepository } from "./application/ports/requirements-repository";
import { createPrismaRequirementsRepository } from "./persistence/prisma-requirements-repository";

export const RequirementsLayer = Layer.effect(
  StudentRequirementsRepository,
  Effect.gen(function* RequirementsLayer() {
    const { db } = yield* DatabaseService;

    return StudentRequirementsRepository.of(
      createPrismaRequirementsRepository(db)
    );
  })
);
