import { Layer, Effect } from "effect";

import { identityDatabaseError } from "./application/identity-errors";
import { AuthorityAccountWorkflow } from "./application/ports/authority-account-workflow";
import { DenialAuditWriter } from "./application/ports/denial-audit-writer";
import { IdentityRepository } from "./application/ports/identity-repository";
import { InvitationDeliveryRepository } from "./application/ports/invitation-delivery-repository";
import { TermsRepository } from "./application/ports/terms-repository";
import { createDenialAuditWriter } from "./application/record-denial";
import { createPrismaAuthorityAccountWorkflow } from "./persistence/prisma-authority-account-workflow";
import { createPrismaIdentityRepository } from "./persistence/prisma-identity-repository";
import { invitationDeliveryRepository } from "./persistence/prisma-invitation-delivery-repository";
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
  DenialAuditWriter.of(createDenialAuditWriter())
);

const TermsRepositoryLive = Layer.succeed(
  TermsRepository,
  TermsRepository.of(createPrismaTermsRepository())
);

const AuthorityAccountWorkflowLive = Layer.succeed(
  AuthorityAccountWorkflow,
  AuthorityAccountWorkflow.of(createPrismaAuthorityAccountWorkflow())
);

export const IdentityLayer = Layer.mergeAll(
  IdentityRepositoryLive,
  DenialAuditWriterLive,
  TermsRepositoryLive,
  AuthorityAccountWorkflowLive,
  Layer.succeed(InvitationDeliveryRepository, invitationDeliveryRepository)
);
