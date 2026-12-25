import {
  AuditorDeactivationContinuity,
  identityDatabaseError,
} from "@core/modules/identity/identity.public";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Layer } from "effect";

interface ReleaseTotals {
  readonly released: number;
  readonly waiting: number;
}

const releaseRequest = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    auditorId: bigint;
    row: {
      id: bigint;
      reference: string;
      status: string;
      version: number;
    };
  }
) => {
  const waiting = input.row.status === "revision";

  const changed = await db.verificationRequest.updateMany({
    data: {
      activityAt: null,
      ownerId: null,
      reminded: false,
      status: waiting ? "revision" : "submitted",
      version: { increment: 1 },
    },
    where: {
      completedAt: null,
      id: input.row.id,
      ownerId: input.auditorId,
      version: input.row.version,
    },
  });

  if (changed.count === 0) {
    return { released: 0, waiting: 0 };
  }

  await db.verificationEvent.create({
    data: {
      action: "release",
      actorId: input.actorId,
      ownerId: null,
      previousOwner: input.auditorId,
      reference: input.row.reference,
      text: waiting
        ? "Auditor deactivated. Applicant revision remains waiting until resubmission."
        : "Auditor deactivated. Request returned to the shared queue.",
    },
  });

  return waiting ? { released: 0, waiting: 1 } : { released: 1, waiting: 0 };
};

const release = async (
  db: DatabaseClient,
  input: { actorId: string; auditorId: string }
) => {
  const auditorId = toBigIntId(input.auditorId);

  if (auditorId === null) {
    return { cancelledReminders: 0, released: 0, waitingRevisions: 0 };
  }

  const actorId = toBigIntId(input.actorId);
  await db.$queryRaw`SELECT id FROM verification_requests WHERE owner_id = ${auditorId} AND completed_at IS NULL FOR UPDATE`;

  const rows = await db.verificationRequest.findMany({
    orderBy: { id: "asc" },
    where: { completedAt: null, ownerId: auditorId },
  });

  if (rows.length === 0) {
    return { cancelledReminders: 0, released: 0, waitingRevisions: 0 };
  }

  const releaseRows: (
    index: number,
    totals: ReleaseTotals
  ) => Promise<ReleaseTotals> = async (index, totals) => {
    const row = rows[index];

    if (row === undefined) {
      return totals;
    }

    const change = await releaseRequest(db, { actorId, auditorId, row });

    return await releaseRows(index + 1, {
      released: totals.released + change.released,
      waiting: totals.waiting + change.waiting,
    });
  };

  const changes = await releaseRows(0, { released: 0, waiting: 0 });
  const { released } = changes;
  const waitingRevisions = changes.waiting;
  const references = rows.map((row) => row.reference);

  const cancelled = await db.notification.deleteMany({
    where: {
      notificationType: "company_verification",
      recipientId: auditorId,
      subjectSlug: { in: references },
      subjectType: "verification_request",
      title: "Review this request before automatic release",
    },
  });

  return {
    cancelledReminders: cancelled.count,
    released,
    waitingRevisions,
  };
};

export const AuditorDeactivationContinuityLive = Layer.succeed(
  AuditorDeactivationContinuity,
  AuditorDeactivationContinuity.of({
    releaseWorkFor: (input) =>
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: (cause) =>
            identityDatabaseError("could_not_change_the_account", cause),
          try: async () => await release(db, input),
        })
      ),
  })
);
