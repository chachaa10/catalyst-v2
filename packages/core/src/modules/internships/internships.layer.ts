import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { InternshipsRepository } from "./application/ports/internships-repository";
import { createPrismaInternshipsRepository } from "./persistence/prisma-internships-repository";

export const InternshipsLayer = Layer.effect(
  InternshipsRepository,
  Effect.gen(function* buildRepository() {
    const { db } = yield* DatabaseService;

    return InternshipsRepository.of(createPrismaInternshipsRepository(db));
  })
);
