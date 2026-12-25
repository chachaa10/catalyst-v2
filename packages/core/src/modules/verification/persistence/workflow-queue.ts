import type { Prisma, VerificationState } from "@catalyst-v2/db/generated";
import type {
  AuditInput,
  AuditMetadata,
} from "@core/modules/audit/audit.public";
import { readDuplicateNames } from "@core/modules/verification/application/duplicates";
import type {
  AdminVerificationAssignments,
  SubmitVerificationInput,
  VerificationCommandInput,
  VerificationNoticeEvent,
  VerificationQueueFilters,
  VerificationQueueKind,
  VerificationQueueRow,
  VerificationQueueStatus,
  VerificationQueueView,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";

import { readEvidenceReminders } from "./workflow-evidence-sweep";

const day = 86_400_000;

const active = { banned: false, status: "active" } as const;

type RequestRow = NonNullable<
  Awaited<ReturnType<DatabaseClient["verificationRequest"]["findUnique"]>>
>;

interface QueuePerson {
  readonly email: string;
  readonly id: bigint;
  readonly role: string;
}

const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.user.findFirst({
    select: { id: true, institutionId: true },
    where: {
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    },
  });

const eventRecipients = (
  row: { applicantId: bigint; ownerId: bigint | null },
  action: string,
  ownerId: bigint | null
) => {
  if (action === "note") {
    return [];
  }

  const set = new Set<bigint>();

  if (row.ownerId !== null) {
    set.add(row.ownerId);
  }

  if (ownerId !== null) {
    set.add(ownerId);
  }

  if (["revision", "clarify", "approve", "reject"].includes(action)) {
    set.add(row.applicantId);
  }

  return [...set];
};

const contactsFor = async (db: DatabaseClient, ids: readonly bigint[]) => {
  if (ids.length === 0) {
    return [] satisfies QueuePerson[];
  }

  const rows = await db.user.findMany({
    orderBy: { id: "asc" },
    select: { email: true, id: true, role: true },
    where: { id: { in: [...new Set(ids)] } },
  });

  return rows satisfies QueuePerson[];
};

const noticeEventsFor = async (
  db: DatabaseClient,
  input: {
    action: string;
    recipients: readonly bigint[];
    row: {
      id: bigint;
      reference: string;
    };
  }
) => {
  const recipients = await contactsFor(db, input.recipients);

  return recipients.map(
    (recipient) =>
      ({
        body: input.row.reference,
        dedupeKey: `verification-${String(input.row.id)}-${input.action}-${String(recipient.id)}`,
        recipient: {
          email: recipient.email,
          id: String(recipient.id),
          role: recipient.role,
        },
        relatedId: input.row.reference,
        relatedType: "verification_request",
        title:
          input.action === "reminder"
            ? "Review this request before automatic release"
            : `Verification request: ${input.action}`,
      }) satisfies VerificationNoticeEvent
  );
};

const companyIdForRequest = async (db: DatabaseClient, reference: string) => {
  const version = await db.registrationVersion.findFirst({
    orderBy: { revision: "desc" },
    select: { companyId: true },
    where: { reference },
  });

  if (version !== null) {
    return version.companyId;
  }

  const obligation = await db.evidenceObligation.findUnique({
    select: { companyId: true },
    where: { reference },
  });

  return obligation?.companyId ?? null;
};

const requestAudit = async (
  db: DatabaseClient,
  input: {
    action: string;
    actorId: string | null;
    actorRole: string | null;
    newValues: AuditMetadata;
    previousValues: AuditMetadata;
    reason?: string | null;
    reference: string;
  }
) => {
  const companyId = await companyIdForRequest(db, input.reference);

  const audit = {
    action: `verification.${input.action}`,
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: input.newValues,
    outcome: "done",
    previousValues: input.previousValues,
    reason: input.reason ?? null,
    targetId: companyId === null ? input.reference : String(companyId),
    targetType: companyId === null ? "verification_request" : "company",
  } satisfies AuditInput;

  return audit;
};

const ownerText = (id: bigint | null) => (id === null ? null : String(id));

const record = async (
  db: DatabaseClient,
  row: RequestRow,
  input: {
    action: string;
    actorId: bigint | null;
    ownerId: bigint | null;
    status: VerificationState;
    text?: string | undefined;
  }
) => {
  const event = await db.verificationEvent.create({
    data: {
      action: input.action,
      actorId: input.actorId,
      newValues: {
        ownerId: ownerText(input.ownerId),
        status: input.status,
      },
      ownerId: input.ownerId,
      previousOwner: row.ownerId,
      previousValues: {
        ownerId: ownerText(row.ownerId),
        status: row.status,
      },
      reason: input.text ?? null,
      reference: row.reference,
      text: input.text ?? null,
    },
    select: { id: true },
  });

  return event;
};

const review = (
  row: RequestRow,
  userId: bigint,
  input: VerificationCommandInput,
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

  if (action === "withdraw" || action === "resubmit" || action === "reassign") {
    return null;
  }

  const status = {
    approve: "approved",
    clarify: row.status,
    note: row.status,
    reject: "rejected",
    revision: "revision",
  } as const;

  return { ownerId: userId, status: status[action] };
};

export const transition = async (
  db: DatabaseClient,
  row: RequestRow,
  actor: Actor,
  input: VerificationCommandInput,
  now: Date
) => {
  const { action, target } = input;
  const userId = BigInt(actor.userId);

  const available = async (id: bigint) =>
    await db.user.findFirst({
      select: { id: true },
      where: {
        ...active,
        id,
        institutionId: row.institutionId,
        role: "auditor",
      },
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
  status: VerificationState,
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
      select: { id: true },
      where: { reference: row.reference },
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
    select: { id: true },
    where: { reference: row.reference },
  });

  return version !== null;
};

const updateData = (input: {
  action: string;
  now: Date;
  ownerId: bigint | null;
  row: RequestRow;
  status: VerificationState;
}) => ({
  activityAt: activityStart(input.status, input.ownerId, input.now),
  completedAt: ["approved", "rejected", "withdrawn"].includes(input.status)
    ? input.now
    : null,
  ownerId: input.ownerId,
  reminded: false,
  resubmittedAt:
    input.action === "resubmit" ? input.now : input.row.resubmittedAt,
  status: input.status,
  version: { increment: 1 },
});

const emptyUpdate = () =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value: false,
  }) satisfies WorkflowResult<boolean>;

export const updateVerification = async (
  db: DatabaseClient,
  input: {
    actor: Actor;
    command: VerificationCommandInput;
    now: Date;
  }
) => {
  const { actor, command, now } = input;
  const user = await principal(db, actor);

  if (!user || user.institutionId === null) {
    return emptyUpdate();
  }

  const row = await db.verificationRequest.findFirst({
    where: {
      completedAt: null,
      institutionId: user.institutionId,
      reference: command.reference,
    },
  });

  if (!row || (await dedicatedReview(db, row, command.action))) {
    return emptyUpdate();
  }

  const next = await transition(db, row, actor, command, now);

  if (next === null) {
    return emptyUpdate();
  }

  const { ownerId, status } = next;

  const changed = await db.verificationRequest.updateMany({
    data: updateData({ action: command.action, now, ownerId, row, status }),
    where: { id: row.id, version: row.version },
  });

  if (!changed.count) {
    return emptyUpdate();
  }

  await record(db, row, {
    action: command.action,
    actorId: user.id,
    ownerId,
    status,
    text: command.text,
  });

  const recipients = eventRecipients(row, command.action, ownerId);

  const noticeEvents = await noticeEventsFor(db, {
    action: command.action,
    recipients,
    row,
  });

  const audit = await requestAudit(db, {
    action: command.action,
    actorId: String(user.id),
    actorRole: actor.role,
    newValues: { ownerId: ownerText(ownerId), status },
    previousValues: { ownerId: ownerText(row.ownerId), status: row.status },
    reason: command.text ?? null,
    reference: row.reference,
  });

  return {
    auditEvents: [audit],
    noticeEvents,
    value: true,
  } satisfies WorkflowResult<boolean>;
};

const sweepRow = async (db: DatabaseClient, row: RequestRow, now: Date) => {
  const release =
    now.getTime() - (row.activityAt?.getTime() ?? now.getTime()) >= 5 * day;

  if (!release && row.reminded) {
    return null;
  }

  const ownerId = release ? null : row.ownerId;
  const status: VerificationState = release ? "submitted" : row.status;

  const result = await db.verificationRequest.updateMany({
    data: {
      activityAt: release ? null : row.activityAt,
      ownerId,
      reminded: !release,
      status,
      version: { increment: 1 },
    },
    where: { id: row.id, version: row.version },
  });

  if (!result.count) {
    return null;
  }

  const action = release ? "release" : "reminder";

  await record(db, row, { action, actorId: null, ownerId, status });

  const recipients = eventRecipients(row, action, ownerId);

  const noticeEvents = await noticeEventsFor(db, {
    action,
    recipients,
    row,
  });

  const audit = await requestAudit(db, {
    action,
    actorId: null,
    actorRole: "system",
    newValues: { ownerId: ownerText(ownerId), status },
    previousValues: { ownerId: ownerText(row.ownerId), status: row.status },
    reason: null,
    reference: row.reference,
  });

  return { audit, noticeEvents };
};

export const sweepVerification = async (db: DatabaseClient, now: Date) => {
  const reminders = await readEvidenceReminders(db, now);

  const due = await db.verificationRequest.findMany({
    orderBy: { id: "asc" },
    where: {
      activityAt: { lte: new Date(now.getTime() - 4 * day) },
      completedAt: null,
      ownerId: { not: null },
      status: { not: "revision" },
    },
  });

  const auditEvents: AuditInput[] = [...reminders.auditEvents];
  const noticeEvents: VerificationNoticeEvent[] = [...reminders.noticeEvents];

  const outcomes = await Promise.all(
    due.map(async (row) => await sweepRow(db, row, now))
  );

  let changedCount = 0;

  for (const outcome of outcomes) {
    if (outcome === null) {
      continue;
    }

    changedCount += 1;
    noticeEvents.push(...outcome.noticeEvents);
    auditEvents.push(outcome.audit);
  }

  return {
    auditEvents,
    noticeEvents,
    value: changedCount,
  } satisfies WorkflowResult<number>;
};

export const submitVerification = async (
  db: DatabaseClient,
  input: SubmitVerificationInput
) => {
  const applicant = await db.user.findFirst({
    select: { id: true },
    where: {
      ...active,
      id: BigInt(input.applicantId),
      institutionId: BigInt(input.institutionId),
    },
  });

  if (!applicant) {
    return false;
  }

  await db.verificationRequest.create({
    data: {
      applicantId: applicant.id,
      city: input.city,
      companyName: input.companyName,
      duplicates: [...input.duplicates],
      events: {
        create: {
          action: "submit",
          actorId: applicant.id,
          newValues: { status: "submitted" },
          previousValues: {},
        },
      },
      industry: input.industry,
      institutionId: BigInt(input.institutionId),
      kind: input.kind,
      missing: input.required.filter((item) => !input.provided.includes(item)),
      organizationType: input.organizationType,
      province: input.province,
      reference: input.reference,
    },
  });

  return true;
};

const queueWhere = (filters: VerificationQueueFilters, start: number) => {
  const where: Prisma.VerificationRequestWhereInput = {};

  if (filters.kind !== undefined) {
    where.kind = filters.kind;
  }

  if (filters.status !== undefined) {
    where.status = filters.status;
  }

  if (filters.assigned !== undefined) {
    where.ownerId = BigInt(filters.assigned);
  }

  if (filters.date !== undefined) {
    where.submittedAt = { gte: new Date(start), lt: new Date(start + day) };
  }

  return where;
};

const queueRowView = (
  row: {
    city: string;
    companyName: string;
    completedAt: Date | null;
    duplicates: string[];
    industry: string;
    kind: VerificationQueueKind;
    missing: string[];
    organizationType: string;
    ownerId: bigint | null;
    province: string;
    reference: string;
    status: VerificationQueueStatus;
    submittedAt: Date;
  },
  userId: bigint,
  duplicateNames: ReadonlyMap<string, readonly string[]>,
  now: Date
) =>
  ({
    city: row.city,
    claimable:
      row.ownerId === null && !row.completedAt && row.status !== "revision",
    companyName: row.companyName,
    duplicates: [
      ...new Set([
        ...row.duplicates,
        ...(duplicateNames.get(row.reference) ?? []),
      ]),
    ],
    industry: row.industry,
    kind: row.kind,
    missing: row.missing,
    myStatus: row.ownerId === userId ? row.status : null,
    organizationType: row.organizationType,
    province: row.province,
    reference: row.reference,
    submittedAt: row.submittedAt,
    waitingDays: Math.floor(
      ((row.completedAt?.getTime() ?? now.getTime()) -
        row.submittedAt.getTime()) /
        day
    ),
  }) satisfies VerificationQueueRow;

export const verificationQueue = async (
  db: DatabaseClient,
  input: {
    actor: Actor;
    filters: VerificationQueueFilters;
    now: Date;
  }
) => {
  const { actor, filters, now } = input;
  const user = await principal(db, actor);

  if (actor.role !== "auditor" || !user || user.institutionId === null) {
    return {
      auditors: [],
      rows: [],
      view: "unassigned",
    } satisfies VerificationQueueView;
  }

  const { institutionId } = user;
  const mine = { completedAt: null, institutionId, ownerId: user.id };

  const view =
    filters.view ??
    ((await db.verificationRequest.count({ where: mine })) > 0
      ? "mine"
      : "unassigned");

  const start =
    filters.date === undefined
      ? 0
      : Date.parse(`${filters.date}T00:00:00+08:00`);

  const views = {
    all: {},
    completed: { completedAt: { not: null } },
    mine,
    resubmitted: { status: "resubmitted" },
    revision: { status: "revision" },
    unassigned: {
      completedAt: null,
      ownerId: null,
      status: { not: "revision" },
    },
  } as const;

  const auditors = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    where: { ...active, institutionId, role: "auditor" },
  });

  const rows = await db.verificationRequest.findMany({
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: {
      city: true,
      companyName: true,
      completedAt: true,
      duplicates: true,
      industry: true,
      kind: true,
      missing: true,
      organizationType: true,
      ownerId: true,
      province: true,
      reference: true,
      status: true,
      submittedAt: true,
    },
    where: {
      institutionId,
      AND: [views[view]],
      ...queueWhere(filters, start),
    },
  });

  const duplicateNames = await readDuplicateNames(
    db,
    rows.map((row) => row.reference)
  );

  return {
    auditors: auditors.map((auditor) => ({
      id: String(auditor.id),
      name: auditor.name,
    })),
    rows: rows.map((row) => queueRowView(row, user.id, duplicateNames, now)),
    view,
  } satisfies VerificationQueueView;
};

const searchWhere = (institutionId: bigint, search: string) => {
  const base = { completedAt: null, institutionId };

  if (search === "") {
    return base;
  }

  return {
    ...base,
    companyName: { contains: search, mode: "insensitive" as const },
  };
};

export const adminVerificationAssignments = async (
  db: DatabaseClient,
  input: { actor: Actor; search?: string | undefined }
) => {
  const admin = await principal(db, input.actor);

  if (!admin || admin.institutionId === null) {
    return {
      auditors: [],
      requests: [],
    } satisfies AdminVerificationAssignments;
  }

  const { institutionId } = admin;
  const search = input.search ?? "";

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
    where: searchWhere(institutionId, search),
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

  return {
    auditors: auditors.map((auditor) => ({
      id: String(auditor.id),
      name: auditor.name,
    })),
    requests: requests.map((request) => ({
      assignedAuditorId:
        request.ownerId === null ? null : String(request.ownerId),
      assignedAuditorName:
        request.ownerId === null
          ? null
          : (ownerNames.get(request.ownerId) ?? null),
      companyName: request.companyName,
      reference: request.reference,
      status: request.status,
    })),
  } satisfies AdminVerificationAssignments;
};

export const isVerificationEvidence = async (
  db: DatabaseClient,
  storageKey: string
) => {
  const evidence = await db.companyDocument.findFirst({
    select: { id: true },
    where: { file: { storageKey } },
  });

  return evidence !== null;
};
