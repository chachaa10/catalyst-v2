import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { PlacementsRepository } from "./application/ports/placements-repository";
import { createPrismaPlacementsRepository } from "./persistence/prisma-placements-repository";

export const PlacementsRepositoryLive = Layer.effect(
  PlacementsRepository,
  Effect.gen(function* PlacementsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return PlacementsRepository.of(createPrismaPlacementsRepository(db));
  })
);

export const PlacementsLayer = PlacementsRepositoryLive;
