import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { OrganizationsRepository } from "./application/ports/organizations-repository";
import { createPrismaOrganizationsRepository } from "./persistence/prisma-organizations-repository";

export const OrganizationsLayer = Layer.effect(
  OrganizationsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return OrganizationsRepository.of(createPrismaOrganizationsRepository(db));
  })
);
