import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type { InvitationDeliveryRepositoryContract } from "@core/modules/identity/application/ports/invitation-delivery-repository";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

const run = <A>(operation: (db: DatabaseClient) => Promise<A>) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) =>
        identityDatabaseError("could_not_create_the_invitation", cause),
      try: async () => await operation(db),
    })
  );

export const invitationDeliveryRepository: InvitationDeliveryRepositoryContract =
  {
    findSubject: (email) =>
      run(async (db) => {
        const target = await db.user.findUnique({
          where: { email },
          select: { id: true },
        });

        return target === null ? null : { subjectId: target.id };
      }),

    findEligibleRecipient: (userId) =>
      run(
        async (db) =>
          await db.user.findFirst({
            where: {
              id: userId,
              archivedAt: null,
              banned: false,
              status: "pending_activation",
              role: { in: ["student", "adviser", "auditor"] },
              accounts: { none: {} },
            },
            select: {
              email: true,
              invitationTokenExpiresAt: true,
              invitationTokenHash: true,
            },
          })
      ),

    storeToken: (input) =>
      run(async (db) => {
        await db.user.update({
          where: {
            id: input.userId,
            status: "pending_activation",
            email: input.email,
            banned: false,
            archivedAt: null,
          },
          data: {
            invitationTokenHash: input.hash,
            invitationTokenExpiresAt: input.expiresAt,
          },
        });
      }),

    clearRefusedToken: (input) =>
      run(async (db) => {
        const ownedJob = await db.job.findUnique({
          where: {
            id: input.jobId,
            leaseExpiresAt: input.leaseExpiresAt,
            status: "processing",
          },
          select: { id: true },
        });

        if (ownedJob === null) {
          return;
        }

        await db.user.updateMany({
          where: {
            id: input.userId,
            email: input.email,
            status: "pending_activation",
            invitationTokenHash: input.hash,
            invitationTokenExpiresAt: input.expiresAt,
          },
          data: {
            invitationTokenHash: null,
            invitationTokenExpiresAt: null,
          },
        });
      }),
  };
