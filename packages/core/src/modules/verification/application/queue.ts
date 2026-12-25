import type { Actor } from "@core/shared/actor";
import { withActiveDatabase, withTransaction } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Clock, Effect, Schema } from "effect";

import { readDuplicateNames } from "./duplicates";
import { runEvidenceReminders } from "./evidence-sweep";
import { verificationForbiddenError } from "./verification-errors";

const day = 86_400_000;

const kinds = Schema.Literals([
  "registration",
  "proposal",
  "claim",
  "replacement",
  "change",
  "renewal",
]);

const statuses = Schema.Literals([
  "submitted",
  "reviewing",
  "revision",
  "resubmitted",
  "approved",
  "rejected",
  "withdrawn",
]);

const submission = Schema.Struct({
  institutionId: Schema.String,
  applicantId: Schema.String,
  reference: Schema.NonEmptyString,
  kind: kinds,
  companyName: Schema.NonEmptyString,
  organizationType: Schema.String,
  industry: Schema.String,
  city: Schema.String,
  province: Schema.String,
  required: Schema.Array(Schema.String),
  provided: Schema.Array(Schema.String),
  duplicates: Schema.Array(Schema.String),
});

export const transaction = <A>(work: (db: DatabaseClient) => Promise<A>) =>
  withTransaction(
    withActiveDatabase((db) => Effect.tryPromise(async () => await work(db)))
  );

export const isVerificationEvidence = (storageKey: string) =>
  transaction(async (db) => {
    const evidence = await db.companyDocument.findFirst({
      where: { file: { storageKey } },
      select: { id: true },
    });

    return evidence !== null;
  });

const active = { status: "active", banned: false } as const;

export const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.user.findFirst({
    where: {
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    },
    select: { id: true, institutionId: true },
  });

export const submitVerification = Effect.fn("verification.submit")(
  function* submitVerification(input: typeof submission.Type) {
    const {
      institutionId,
      applicantId,
      required,
      provided,
      duplicates,
      ...fields
    } = yield* Schema.decodeEffect(submission)(input);

    return yield* transaction(async (db) => {
      const applicant = await db.user.findFirst({
        where: {
          ...active,
          id: BigInt(applicantId),
          institutionId: BigInt(institutionId),
        },
        select: { id: true },
      });

      if (!applicant) {
        return false;
      }

      await db.verificationRequest.create({
        data: {
          ...fields,
          institutionId: BigInt(institutionId),
          applicantId: applicant.id,
          missing: required.filter((item) => !provided.includes(item)),
          duplicates: [...duplicates],
          events: { create: { actorId: applicant.id, action: "submit" } },
        },
      });

      return true;
    });
  }
);

const filters = Schema.Struct({
  view: Schema.optional(
    Schema.Literals([
      "all",
      "unassigned",
      "mine",
      "revision",
      "resubmitted",
      "completed",
    ])
  ),
  kind: Schema.optional(kinds),
  status: Schema.optional(statuses),
  assigned: Schema.optional(
    Schema.String.check(Schema.isPattern(/^\d{1,18}$/u))
  ),
  date: Schema.optional(
    Schema.String.check(Schema.isPattern(/^\d{4}-\d\d-\d\d$/u))
  ),
});

interface QueueConditions {
  kind?: typeof kinds.Type;
  status?: typeof statuses.Type;
  ownerId?: bigint;
  submittedAt?: { gte: Date; lt: Date };
}

const filterConditions = (f: typeof filters.Type, start: number) => {
  const where: QueueConditions = {};

  if (f.kind !== undefined) {
    where.kind = f.kind;
  }

  if (f.status !== undefined) {
    where.status = f.status;
  }

  if (f.assigned !== undefined) {
    where.ownerId = BigInt(f.assigned);
  }

  if (f.date !== undefined) {
    where.submittedAt = { gte: new Date(start), lt: new Date(start + day) };
  }

  return where;
};

export const verificationQueue = Effect.fn("verification.queue")(
  function* verificationQueue(
    actor: Actor,
    input: Readonly<Record<string, string>>
  ) {
    const f = yield* Schema.decodeEffect(filters)(input);

    return yield* transaction(async (db) => {
      const user = await principal(db, actor);

      if (actor.role !== "auditor" || !user || user.institutionId === null) {
        return { view: "unassigned", rows: [], auditors: [] };
      }

      const { institutionId } = user;
      const mine = { institutionId, ownerId: user.id, completedAt: null };

      const view =
        f.view ??
        ((await db.verificationRequest.count({ where: mine }))
          ? "mine"
          : "unassigned");

      const start = Date.parse(`${f.date}T00:00:00+08:00`);

      const views = {
        all: {},
        mine,
        unassigned: {
          ownerId: null,
          completedAt: null,
          status: { not: "revision" },
        },
        revision: { status: "revision" },
        resubmitted: { status: "resubmitted" },
        completed: { completedAt: { not: null } },
      } as const;

      const auditors = await db.user.findMany({
        where: { ...active, institutionId, role: "auditor" },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });

      const rows = await db.verificationRequest.findMany({
        where: {
          institutionId,
          AND: [views[view]],
          ...filterConditions(f, start),
        },
        orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
        select: {
          reference: true,
          companyName: true,
          organizationType: true,
          industry: true,
          city: true,
          province: true,
          kind: true,
          submittedAt: true,
          completedAt: true,
          missing: true,
          duplicates: true,
          ownerId: true,
          status: true,
        },
      });

      const duplicateNames = await readDuplicateNames(
        db,
        rows.map((row) => row.reference)
      );

      return {
        view,
        auditors: auditors.map((a) => ({ name: a.name, id: String(a.id) })),
        rows: rows.map(({ ownerId, status, completedAt, ...safe }) => ({
          ...safe,
          duplicates: [
            ...new Set([
              ...safe.duplicates,
              ...(duplicateNames.get(safe.reference) ?? []),
            ]),
          ],
          claimable: ownerId === null && !completedAt && status !== "revision",
          waitingDays: Math.floor(
            ((completedAt?.getTime() ?? Date.now()) -
              safe.submittedAt.getTime()) /
              day
          ),
          myStatus: ownerId === user.id ? status : null,
        })),
      };
    });
  }
);

export interface AdminVerificationAssignmentRow {
  readonly assignedAuditorId: string | null;
  readonly assignedAuditorName: string | null;
  readonly companyName: string;
  readonly reference: string;
  readonly status: typeof statuses.Type;
}

export interface AdminVerificationAssignments {
  readonly auditors: readonly { readonly id: string; readonly name: string }[];
  readonly requests: readonly AdminVerificationAssignmentRow[];
}

const adminAssignmentFilters = Schema.Struct({
  search: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(120))
    )
  ),
});

const adminAssignmentWhere = (institutionId: bigint, search: string) => {
  const base = { completedAt: null, institutionId } as const;

  if (search === "") {
    return base;
  }

  return {
    ...base,
    companyName: { contains: search, mode: "insensitive" as const },
  };
};

const adminAssignmentRow = (
  request: {
    companyName: string;
    ownerId: bigint | null;
    reference: string;
    status: typeof statuses.Type;
  },
  ownerNames: ReadonlyMap<bigint, string>
) =>
  ({
    assignedAuditorId:
      request.ownerId === null ? null : String(request.ownerId),
    assignedAuditorName:
      request.ownerId === null
        ? null
        : (ownerNames.get(request.ownerId) ?? null),
    companyName: request.companyName,
    reference: request.reference,
    status: request.status,
  }) satisfies AdminVerificationAssignmentRow;

export const adminVerificationAssignments = Effect.fn(
  "verification.adminAssignments"
)(function* adminVerificationAssignments(input: {
  actor: Actor;
  search?: string;
}) {
  if (input.actor.role !== "admin") {
    return yield* verificationForbiddenError(
      "only_an_admin_can_assign_a_request"
    );
  }

  const adminFilters = yield* Schema.decodeEffect(adminAssignmentFilters)({
    search: input.search,
  });

  return yield* transaction(async (db) => {
    const admin = await principal(db, input.actor);

    if (!admin || admin.institutionId === null) {
      return { auditors: [], requests: [] };
    }

    const { institutionId } = admin;
    const search = adminFilters.search ?? "";

    const auditors = await db.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      where: { ...active, institutionId, role: "auditor" },
    });

    const requests = await db.verificationRequest.findMany({
      orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
      select: {
        companyName: true,
        ownerId: true,
        reference: true,
        status: true,
      },
      where: adminAssignmentWhere(institutionId, search),
    });

    const ownerIds = [
      ...new Set(
        requests.flatMap((request) =>
          request.ownerId === null ? [] : [request.ownerId]
        )
      ),
    ];

    const owners =
      ownerIds.length === 0
        ? []
        : await db.user.findMany({
            select: { id: true, name: true },
            where: { id: { in: ownerIds } },
          });

    const ownerNames = new Map(owners.map((owner) => [owner.id, owner.name]));

    const result: AdminVerificationAssignments = {
      auditors: auditors.map((auditor) => ({
        id: String(auditor.id),
        name: auditor.name,
      })),
      requests: requests.map((request) =>
        adminAssignmentRow(request, ownerNames)
      ),
    };

    return result;
  });
});

type RequestRow = NonNullable<
  Awaited<ReturnType<DatabaseClient["verificationRequest"]["findUnique"]>>
>;

export const record = async (
  db: DatabaseClient,
  row: RequestRow,
  action: string,
  actorId: bigint | null,
  ownerId: bigint | null,
  text?: string
) => {
  const event = await db.verificationEvent.create({
    data: {
      reference: row.reference,
      actorId,
      previousOwner: row.ownerId,
      ownerId,
      action,
      text: text ?? null,
    },
  });

  if (action === "note") {
    return;
  }

  const recipients = new Set([row.ownerId, ownerId]);

  if (["revision", "clarify", "approve", "reject"].includes(action)) {
    recipients.add(row.applicantId);
  }

  await db.notification.createMany({
    data: recipients
      .values()
      .filter((id) => id !== null)
      .map((recipientId) => ({
        slug: `verification-${event.id}-${recipientId}`,
        recipientId,
        notificationType: "company_verification" as const,
        subjectType: "verification_request",
        subjectId: row.id,
        subjectSlug: row.reference,
        title:
          action === "reminder"
            ? "Review this request before automatic release"
            : `Verification request: ${action}`,
        body: row.reference,
      }))
      .toArray(),
  });
};

const command = Schema.Struct({
  reference: Schema.NonEmptyString,
  action: Schema.Literals([
    "claim",
    "note",
    "clarify",
    "revision",
    "resubmit",
    "approve",
    "reject",
    "withdraw",
    "reassign",
  ]),
  text: Schema.optional(Schema.String),
  target: Schema.optional(Schema.String),
});

const review = (
  row: RequestRow,
  userId: bigint,
  input: typeof command.Type,
  now: Date
) => {
  const { action, text } = input;

  if (row.status === "revision") {
    return null;
  }

  if (action === "claim") {
    return row.ownerId === null
      ? ({
          ownerId: userId,
          status: row.status === "submitted" ? "reviewing" : row.status,
        } as const)
      : null;
  }

  if (
    row.ownerId !== userId ||
    row.activityAt === null ||
    now.getTime() - row.activityAt.getTime() >= 5 * day
  ) {
    return null;
  }

  if (
    ["note", "clarify", "revision"].includes(action) &&
    (text ?? "").trim() === ""
  ) {
    return null;
  }

  const status = {
    approve: "approved",
    reject: "rejected",
    revision: "revision",
    note: row.status,
    clarify: row.status,
  } as const;

  if (action === "withdraw" || action === "resubmit" || action === "reassign") {
    return null;
  }

  return { ownerId: userId, status: status[action] };
};

export const transition = async (
  db: DatabaseClient,
  row: RequestRow,
  actor: Actor,
  input: typeof command.Type,
  now: Date
) => {
  const { target, action } = input;
  const userId = BigInt(actor.userId);

  const available = async (id: bigint) =>
    await db.user.findFirst({
      where: {
        ...active,
        id,
        institutionId: row.institutionId,
        role: "auditor",
      },
      select: { id: true },
    });

  if (action === "reassign") {
    if (
      actor.role !== "admin" ||
      target === undefined ||
      !(await available(BigInt(target)))
    ) {
      return null;
    }

    return {
      ownerId: BigInt(target),
      status: row.status === "submitted" ? "reviewing" : row.status,
    } as const;
  }

  if (action === "withdraw" && row.applicantId === userId) {
    return { ownerId: row.ownerId, status: "withdrawn" as const };
  }

  if (
    action === "resubmit" &&
    row.applicantId === userId &&
    row.status === "revision"
  ) {
    const owner = row.ownerId === null ? null : await available(row.ownerId);

    return { ownerId: owner?.id ?? null, status: "resubmitted" as const };
  }

  if (actor.role !== "auditor") {
    return null;
  }

  return review(row, userId, input, now);
};

const activityStart = (
  status: RequestRow["status"],
  ownerId: bigint | null,
  now: Date
) => (status === "revision" || ownerId === null ? null : now);

const protectedActions = new Set([
  "approve",
  "reject",
  "revision",
  "resubmit",
  "withdraw",
]);

const dedicatedReview = async (
  db: DatabaseClient,
  row: RequestRow,
  action: string
) => {
  if (!protectedActions.has(action)) {
    return false;
  }

  if (row.kind === "renewal") {
    const item = await db.evidenceObligation.findUnique({
      where: { reference: row.reference },
      select: { id: true },
    });

    return item !== null;
  }

  if (
    !["registration", "proposal", "claim", "replacement", "change"].includes(
      row.kind
    )
  ) {
    return false;
  }

  const version = await db.registrationVersion.findFirst({
    where: { reference: row.reference },
    select: { id: true },
  });

  return version !== null;
};

export const updateVerification = Effect.fn("verification.update")(
  function* updateVerification(actor: Actor, input: typeof command.Type) {
    const { reference, action, text } =
      yield* Schema.decodeEffect(command)(input);

    return yield* transaction(async (db) => {
      const user = await principal(db, actor);

      if (!user || user.institutionId === null) {
        return false;
      }

      const row = await db.verificationRequest.findFirst({
        where: {
          reference,
          institutionId: user.institutionId,
          completedAt: null,
        },
      });

      if (!row || (await dedicatedReview(db, row, action))) {
        return false;
      }

      const now = new Date();

      const next: Pick<RequestRow, "ownerId" | "status"> | null =
        await transition(db, row, actor, input, now);

      if (next === null) {
        return false;
      }

      const { ownerId, status } = next;
      const done = ["approved", "rejected", "withdrawn"].includes(status);

      const changed = await db.verificationRequest.updateMany({
        where: { id: row.id, version: row.version },
        data: {
          version: { increment: 1 },
          ownerId,
          status,
          completedAt: done ? now : null,
          resubmittedAt: action === "resubmit" ? now : row.resubmittedAt,
          activityAt: activityStart(status, ownerId, now),
          reminded: false,
        },
      });

      if (!changed.count) {
        return false;
      }

      await record(db, row, action, user.id, ownerId, text);

      return true;
    });
  }
);

const expire = (row: RequestRow, release: boolean) =>
  transaction(async (db) => {
    const ownerId = release ? null : row.ownerId;

    const result = await db.verificationRequest.updateMany({
      where: { id: row.id, version: row.version },
      data: {
        version: { increment: 1 },
        ownerId,
        reminded: !release,
        activityAt: release ? null : row.activityAt,
        status: release ? "submitted" : row.status,
      },
    });

    if (result.count) {
      await record(db, row, release ? "release" : "reminder", null, ownerId);
    }
  });

export const sweepVerification = Effect.fn("verification.sweep")(
  function* sweepVerification() {
    const now = yield* Clock.currentTimeMillis;

    yield* transaction(
      async (db) => await runEvidenceReminders(db, new Date(now))
    );

    const due = yield* transaction(
      async (db) =>
        await db.verificationRequest.findMany({
          where: {
            completedAt: null,
            ownerId: { not: null },
            status: { not: "revision" },
            activityAt: { lte: new Date(now - 4 * day) },
          },
        })
    );

    for (const row of due) {
      const release = now - (row.activityAt?.getTime() ?? now) >= 5 * day;

      if (!release && row.reminded) {
        continue;
      }

      yield* expire(row, release);
    }
  }
);
