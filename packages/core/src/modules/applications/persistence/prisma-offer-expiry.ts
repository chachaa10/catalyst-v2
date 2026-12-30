import type { ApplicationDatabaseReason } from "@core/modules/applications/application/application-errors";
import type { ExpiredOfferRecord } from "@core/modules/applications/application/ports/applications-ports";
import type { OfferManagementPortContract } from "@core/modules/applications/application/ports/offer-management-port";
import { liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import { expiredOfferDueRowSchema } from "./application-row-schemas";
import type { TransactionClient } from "./student-shared";
import { asApplicationError } from "./student-shared";

const decode = <A>(
  reason: ApplicationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asApplicationError(cause, reason));

const expireOffersInTransaction = async (
  client: TransactionClient,
  input: { now: Date }
) => {
  const dueInputs = await client.orm.public.Offer.select("expiresAt", "slug")
    .include("application", (application) =>
      application
        .select("slug")
        .include("student", (student) => student.select("email", "id"))
    )
    .where((x) => x.expiresAt.lte(input.now))
    .where({ status: "pending" })
    .orderBy((x) => x.expiresAt.asc())
    .all();

  const decoded = Result.all(
    dueInputs.map((row) =>
      Schema.decodeUnknownResult(expiredOfferDueRowSchema)(row)
    )
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const due = decoded.success;

  if (due.length === 0) {
    return Result.succeed([] satisfies ExpiredOfferRecord[]);
  }

  const dueSlugs = due.map((row) => row.slug);

  await client.orm.public.Offer.where((x) => x.expiresAt.lte(input.now))
    .where((x) => x.slug.in(dueSlugs))
    .where({ status: "pending" })
    .updateAndCount({ respondedAt: input.now, status: "expired" });
  await client.orm.public.Application.where((x) =>
    x.slug.in(due.map((row) => row.application.slug))
  )
    .where({ status: "offered" })
    .updateAndCount({ status: "expired" });
  await client.orm.public.OfferExtensionRequest.where((x) =>
    x.offer.some((offer) => offer.slug.in(dueSlugs))
  )
    .where({ status: "pending" })
    .updateAndCount({
      decidedAt: input.now,
      decisionReason: "Offer expired",
      status: "superseded",
    });
  await Promise.all(
    dueSlugs.map(
      async (slug) =>
        await client.orm.public.Job.where((x) =>
          x.idempotencyKey.like(`offer-reminder:${slug}:%`)
        )
          .where((x) => x.status.in(["pending", "retry", "failed"]))
          .deleteAndCount()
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
