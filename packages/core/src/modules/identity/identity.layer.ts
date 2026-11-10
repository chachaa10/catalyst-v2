import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { IdentityRepository } from "./application/ports/identity-repository";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";

export const IdentityRepositoryLive = Layer.effect(
  IdentityRepository,
  Effect.gen(function* IdentityRepositoryLive() {
    const { db } = yield* DatabaseService;
    return IdentityRepository.of(createPrismaIdentityRepository(db));
  })
);

export const IdentityLayer = IdentityRepositoryLive;
