import type { DatabaseClient } from "@catalyst-v2/db";
import {
  AuditorDeactivationContinuity,
  identityDatabaseError,
} from "@core/modules/identity/identity.public";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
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

  const changed = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    id: input.row.id,
    ownerId: input.auditorId,
    version: input.row.version,
  }).updateAndCount((x, { fns }) => ({
    activityAt: null,
    ownerId: null,
    reminded: false,
    status: waiting ? "revision" : "submitted",
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (changed === 0) {
    return { released: 0, waiting: 0 };
  }

  await db.orm.public.VerificationEvent.create({
    action: "release",
    actorId: input.actorId,
    ownerId: null,
    previousOwner: input.auditorId,
    reference: input.row.reference,
    text: waiting
      ? "Auditor deactivated. Applicant revision remains waiting until resubmission."
      : "Auditor deactivated. Request returned to the shared queue.",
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
  await db.orm.public.VerificationRequest.where({
    ownerId: auditorId,
    completedAt: null,
  })
    .forUpdate()
    .all();

  const rows = await db.orm.public.VerificationRequest.orderBy((x) =>
    x.id.asc()
  )
    .where({ completedAt: null, ownerId: auditorId })
    .all();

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

  const cancelled = await db.orm.public.Notification.where({
    notificationType: "company_verification",
    recipientId: auditorId,
    subjectType: "verification_request",
    title: "Review this request before automatic release",
  })
    .where((n) => n.subjectSlug.in(references))
    .deleteAndCount();

  return {
    cancelledReminders: cancelled,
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
