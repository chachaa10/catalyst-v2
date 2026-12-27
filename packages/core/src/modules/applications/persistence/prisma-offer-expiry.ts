import type { ApplicationDatabaseReason } from "@core/modules/applications/application/application-errors";
import type { ExpiredOfferRecord } from "@core/modules/applications/application/ports/applications-ports";
import type { OfferManagementPortContract } from "@core/modules/applications/application/ports/offer-management-port";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { expiredOfferDueRowSchema } from "./application-row-schemas";
import { asApplicationError } from "./student-shared";

const decode = <A>(
  reason: ApplicationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asApplicationError(cause, reason));

const expireOffersInTransaction = async (
  client: DatabaseClient,
  input: { now: Date }
) => {
  const dueInputs = await client.offer.findMany({
    orderBy: { expiresAt: "asc" },
    select: {
      application: {
        select: {
          slug: true,
          student: { select: { email: true, id: true } },
        },
      },
      expiresAt: true,
      slug: true,
    },
    where: {
      expiresAt: { lte: input.now },
      status: "pending",
    },
  });

  const decoded = Result.all(
    dueInputs.map((row) => decodeRowResult(expiredOfferDueRowSchema, row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const due = decoded.success;

  if (due.length === 0) {
    return Result.succeed([] satisfies ExpiredOfferRecord[]);
  }

  const dueSlugs = due.map((row) => row.slug);

  await client.offer.updateMany({
    data: { respondedAt: input.now, status: "expired" },
    where: {
      expiresAt: { lte: input.now },
      slug: { in: dueSlugs },
      status: "pending",
    },
  });
  await client.application.updateMany({
    data: { status: "expired" },
    where: {
      slug: { in: due.map((row) => row.application.slug) },
      status: "offered",
    },
  });
  await client.offerExtensionRequest.updateMany({
    data: {
      decidedAt: input.now,
      decisionReason: "Offer expired",
      status: "superseded",
    },
    where: {
      offer: { slug: { in: dueSlugs } },
      status: "pending",
    },
  });
  await Promise.all(
    dueSlugs.map(
      async (slug) =>
        await client.job.deleteMany({
          where: {
            idempotencyKey: { startsWith: `offer-reminder:${slug}:` },
            status: { in: ["pending", "retry", "failed"] },
          },
        })
    )
  );

  const records: ExpiredOfferRecord[] = due.map((row) => ({
    applicationId: row.application.slug,
    applicationStatus: "expired",
    offerId: row.slug,
    recipientEmail: row.application.student.email,
    recipientUserId: String(row.application.student.id),
    responseDeadline: row.expiresAt?.toISOString() ?? "",
  }));

  return Result.succeed(records);
};

export const prismaOfferExpiryRepository = {
  expireOffers: (input: { actorId: string; actorRole: string; now: Date }) =>
    withActiveDatabase((db) =>
      Effect.gen(function* expireOffersEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asApplicationError(cause, "expire_offers"),
          try: async () =>
            await expireOffersInTransaction(db, { now: input.now }),
        });

        return yield* decode("expire_offers", result);
      })
    ),
} satisfies Pick<OfferManagementPortContract, "expireOffers">;
