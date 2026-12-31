import { and } from "@catalyst-v2/db";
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
        const target = await db.orm.public.User.where({ email })
          .select("id")
          .first();

        return target === null ? null : { subjectId: target.id };
      }),

    findEligibleRecipient: (userId) =>
      run(
        async (db) =>
          await db.orm.public.User.select(
            "email",
            "invitationTokenExpiresAt",
            "invitationTokenHash"
          )
            .where((u) =>
              and(
                u.id.eq(userId),
                u.archivedAt.eq(null),
                u.banned.eq(false),
                u.status.eq("pending_activation"),
                u.role.in(["student", "adviser", "auditor"]),
                u.accounts.none()
              )
            )
            .first()
      ),

    storeToken: (input) =>
      run(async (db) => {
        await db.orm.public.User.where((u) =>
          and(
            u.id.eq(input.userId),
            u.status.eq("pending_activation"),
            u.email.eq(input.email),
            u.banned.eq(false),
            u.archivedAt.eq(null)
          )
        ).updateFirst({
          invitationTokenHash: input.hash,
          invitationTokenExpiresAt: input.expiresAt,
        });
      }),

    clearRefusedToken: (input) =>
      run(async (db) => {
        const ownedJob = await db.orm.public.Job.where((j) =>
          and(
            j.id.eq(input.jobId),
            j.leaseExpiresAt.eq(input.leaseExpiresAt),
            j.status.eq("processing")
          )
        )
          .select("id")
          .first();

        if (ownedJob === null) {
          return;
        }

        await db.orm.public.User.where((u) =>
          and(
            u.id.eq(input.userId),
            u.email.eq(input.email),
            u.status.eq("pending_activation"),
            u.invitationTokenHash.eq(input.hash),
            u.invitationTokenExpiresAt.eq(input.expiresAt)
          )
        ).updateAndCount({
          invitationTokenHash: null,
          invitationTokenExpiresAt: null,
        });
      }),
  };
