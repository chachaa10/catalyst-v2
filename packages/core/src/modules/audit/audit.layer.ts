import { DatabaseService } from "@core/shared/database";
import { Effect, Layer } from "effect";

import { AuditRepository } from "./application/ports/audit-repository";
import { createPrismaAuditRepository } from "./persistence/prisma-audit-repository";

export const AuditRepositoryLive = Layer.effect(
  AuditRepository,
  Effect.gen(function* AuditRepositoryLive() {
    const { db } = yield* DatabaseService;

    return AuditRepository.of(createPrismaAuditRepository(db));
  })
);

export const AuditLayer = AuditRepositoryLive;
