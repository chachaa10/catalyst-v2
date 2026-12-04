import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { InternshipsRepository } from "./application/ports/internships-repository";
import { createPrismaInternshipsRepository } from "./persistence/prisma-internships-repository";

export const InternshipsRepositoryLive = Layer.effect(
  InternshipsRepository,
  Effect.gen(function* InternshipsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return InternshipsRepository.of(createPrismaInternshipsRepository(db));
  })
);

export const InternshipsLayer = InternshipsRepositoryLive;
