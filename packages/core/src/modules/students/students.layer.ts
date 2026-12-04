import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { StudentsRepository } from "./application/ports/students-repository";
import { createPrismaStudentsRepository } from "./persistence/prisma-students-repository";

export const StudentsRepositoryLive = Layer.effect(
  StudentsRepository,
  Effect.gen(function* StudentsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return StudentsRepository.of(createPrismaStudentsRepository(db));
  })
);

export const StudentsLayer = StudentsRepositoryLive;
