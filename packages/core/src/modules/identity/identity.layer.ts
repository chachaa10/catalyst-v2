import { DatabaseService } from "@core/shared/database";
import { databaseError } from "@core/shared/errors";
import { Effect, Layer } from "effect";

import { DenialAuditWriter } from "./application/ports/denial-audit-writer";
import { IdentityRepository } from "./application/ports/identity-repository";
import { TermsRepository } from "./application/ports/terms-repository";
import { createPrismaDenialAuditWriter } from "./persistence/prisma-denial-audit-writer";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";
import { createPrismaTermsRepository } from "./persistence/prisma-terms-repository";

const staffAccountStates = ["active", "deactivated", "invited"] as const;

export const IdentityRepositoryLive = Layer.effect(
  IdentityRepository,
  Effect.gen(function* IdentityRepositoryLive() {
    const { db } = yield* DatabaseService;
    const repository = createPrismaIdentityRepository(db);

    return IdentityRepository.of({
      ...repository,
      listStaff: (role) =>
        repository.listStaff(role).pipe(
          Effect.flatMap(
            Effect.forEach((row) => {
              const state = staffAccountStates.find(
                (candidate) => candidate === row.state
              );

              if (state === undefined) {
                return Effect.fail(
                  databaseError("Could not read the staff account state.")
                );
              }

              return Effect.succeed({ ...row, state });
            })
          )
        ),
    });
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
