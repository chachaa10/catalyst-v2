import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { DenialAuditWriter } from "./application/ports/denial-audit-writer";
import { IdentityRepository } from "./application/ports/identity-repository";
import { createPrismaDenialAuditWriter } from "./persistence/prisma-denial-audit-writer";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";

export const IdentityRepositoryLive = Layer.effect(
  IdentityRepository,
  Effect.gen(function* IdentityRepositoryLive() {
    const { db } = yield* DatabaseService;
    return IdentityRepository.of(createPrismaIdentityRepository(db));
  })
);

export const DenialAuditWriterLive = Layer.effect(
  DenialAuditWriter,
  Effect.gen(function* DenialAuditWriterLive() {
    const { db } = yield* DatabaseService;
    return DenialAuditWriter.of(createPrismaDenialAuditWriter(db));
  })
);

export const IdentityLayer = Layer.mergeAll(
  IdentityRepositoryLive,
  DenialAuditWriterLive
);
