import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";
import { PlacementsRepository } from "./application/ports/placements-repository";
import { createPrismaPlacementWorkflowRepository } from "./persistence/prisma-placement-workflow-repository";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository";

export const PlacementsRepositoryLive = Layer.effect(
  PlacementsRepository,
  Effect.gen(function* PlacementsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementsRepository.of(createPrismaPlacementsRepository(db));
  })
);

export const PlacementWorkflowRepositoryLive = Layer.effect(
  PlacementWorkflowRepository,
  Effect.gen(function* PlacementWorkflowRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementWorkflowRepository.of(
      createPrismaPlacementWorkflowRepository(db)
    );
  })
);

export const PlacementsLayer = Layer.mergeAll(
  PlacementsRepositoryLive,
  PlacementWorkflowRepositoryLive
);
