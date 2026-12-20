import type { ExpiredOfferRecord } from "@core/modules/applications/application/ports/applications-ports";
import type { OfferManagementPortContract } from "@core/modules/applications/application/ports/offer-management-port";
import { decodeRow } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import { expiredOfferDueRowSchema } from "./application-row-schemas";
import { asApplicationError } from "./student-shared";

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
      application: { status: "offered" },
      expiresAt: { lt: input.now },
      status: "pending",
    },
  });

  if (dueInputs.length === 0) {
    return [];
  }

  const due = dueInputs.map((row) => decodeRow(expiredOfferDueRowSchema, row));

  await client.offer.updateMany({
    data: { respondedAt: input.now, status: "expired" },
    where: {
      application: { status: "offered" },
      expiresAt: { lt: input.now },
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

  const records: ExpiredOfferRecord[] = due.map((row) => ({
    applicationId: row.application.slug,
    applicationStatus: "shortlisted",
    offerId: row.slug,
    recipientEmail: row.application.student.email,
    recipientUserId: String(row.application.student.id),
    responseDeadline: row.expiresAt?.toISOString() ?? "",
  }));

  return records;
};

export const prismaOfferExpiryRepository = {
  expireOffers: (input: { actorId: string; actorRole: string; now: Date }) =>
    withActiveDatabase((db) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "expire_offers"),
        try: async () =>
          await expireOffersInTransaction(db, { now: input.now }),
      })
    ),
} satisfies Pick<OfferManagementPortContract, "expireOffers">;
