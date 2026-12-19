import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { RequestsRepository } from "./application/ports/requests-repository";
import { createPrismaRequestsRepository } from "./persistence/prisma-requests-repository";

const RequestsRepositoryLive = Layer.effect(
  RequestsRepository,
  Effect.gen(function* RequestsRepositoryLive() {
    const { db } = yield* DatabaseService;

    return RequestsRepository.of(createPrismaRequestsRepository(db));
  })
);

export const RequestsLayer = RequestsRepositoryLive;
