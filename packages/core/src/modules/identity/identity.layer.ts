import { Effect, Layer } from "effect";

import { DatabaseService } from "../../shared/database";
import { DenialAuditWriter } from "./application/ports/denial-audit-writer";
import { IdentityRepository } from "./application/ports/identity-repository";
import { TermsRepository } from "./application/ports/terms-repository";
import { createPrismaDenialAuditWriter } from "./persistence/prisma-denial-audit-writer";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";
import { createPrismaTermsRepository } from "./persistence/prisma-terms-repository";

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

const TermsRepositoryLive = Layer.effect(
  TermsRepository,
  Effect.gen(function* TermsRepositoryLive() {
    const { db } = yield* DatabaseService;
    return TermsRepository.of(createPrismaTermsRepository(db));
  })
);

export const IdentityLayer = Layer.mergeAll(
  IdentityRepositoryLive,
  DenialAuditWriterLive,
  TermsRepositoryLive
);
