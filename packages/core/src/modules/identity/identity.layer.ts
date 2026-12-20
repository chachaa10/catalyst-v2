import { Layer, Effect } from "effect";

import { identityDatabaseError } from "./application/identity-errors";
import { DenialAuditWriter } from "./application/ports/denial-audit-writer";
import { IdentityRepository } from "./application/ports/identity-repository";
import { TermsRepository } from "./application/ports/terms-repository";
import { createPrismaDenialAuditWriter } from "./persistence/prisma-denial-audit-writer";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";
import { createPrismaTermsRepository } from "./persistence/prisma-terms-repository";

const staffAccountStates = ["active", "deactivated", "invited"] as const;

const repository = createPrismaIdentityRepository();

const IdentityRepositoryLive = Layer.succeed(
  IdentityRepository,
  IdentityRepository.of({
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
                identityDatabaseError("could_not_read_the_staff_account_state")
              );
            }

            return Effect.succeed({ ...row, state });
          })
        )
      ),
  })
);

const DenialAuditWriterLive = Layer.succeed(
  DenialAuditWriter,
  DenialAuditWriter.of(createPrismaDenialAuditWriter())
);

const TermsRepositoryLive = Layer.succeed(
  TermsRepository,
  TermsRepository.of(createPrismaTermsRepository())
);

export const IdentityLayer = Layer.mergeAll(
  IdentityRepositoryLive,
  DenialAuditWriterLive,
  TermsRepositoryLive
);
