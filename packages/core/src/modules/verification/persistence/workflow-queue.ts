import type { DatabaseClient, ResultType } from "@catalyst-v2/db";
import { and } from "@catalyst-v2/db";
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
import { resolveInstitutionId } from "@core/shared/institution";

import { readEvidenceReminders } from "./workflow-evidence-sweep";

const day = 86_400_000;

const active = { banned: false, status: "active" } as const;

type VerificationState =
  | "submitted"
  | "reviewing"
  | "revision"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "withdrawn";

const verificationRequests = (db: DatabaseClient) =>
  db.orm.public.VerificationRequest;

type RequestRow = ResultType<ReturnType<typeof verificationRequests>>;

interface QueuePerson {
  readonly email: string;
  readonly id: bigint;
  readonly role: string;
}

const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.orm.public.User.select("id", "institutionId")
    .where({
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    })
    .first();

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

  const rows = await db.orm.public.User.select("email", "id", "role")
    .where((u) => u.id.in([...new Set(ids)]))
    .orderBy((u) => u.id.asc())
    .all();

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
  const version = await db.orm.public.RegistrationVersion.select("companyId")
    .where({ reference })
    .orderBy((v) => v.revision.desc())
    .first();

  if (version !== null) {
    return version.companyId;
  }

  const obligation = await db.orm.public.EvidenceObligation.select("companyId")
    .where({ reference })
    .first();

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
  const event = await db.orm.public.VerificationEvent.select("id").create({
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
    await db.orm.public.User.select("id")
      .where({
        ...active,
        id,
        institutionId: row.institutionId,
        role: "auditor",
      })
      .first();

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
    const item = await db.orm.public.EvidenceObligation.select("id")
      .where({ reference: row.reference })
      .first();

    return item !== null;
  }

  if (
    !["registration", "proposal", "claim", "replacement", "change"].includes(
      row.kind
    )
  ) {
    return false;
  }

  const version = await db.orm.public.RegistrationVersion.select("id")
    .where({ reference: row.reference })
    .first();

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

  if (!user) {
    return emptyUpdate();
  }

  const institutionId = await resolveInstitutionId(db, user);

  if (institutionId === null) {
    return emptyUpdate();
  }

  const row = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    institutionId,
    reference: command.reference,
  }).first();

  if (!row || (await dedicatedReview(db, row, command.action))) {
    return emptyUpdate();
  }

  const next = await transition(db, row, actor, command, now);

  if (next === null) {
    return emptyUpdate();
  }

  const { ownerId, status } = next;

  const changed = await db.orm.public.VerificationRequest.where({
    id: row.id,
    version: row.version,
  }).updateAndCount((x, { fns }) => ({
    ...updateData({ action: command.action, now, ownerId, row, status }),
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (changed === 0) {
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

  const result = await db.orm.public.VerificationRequest.where({
    id: row.id,
    version: row.version,
  }).updateAndCount((x, { fns }) => ({
    activityAt: release ? null : row.activityAt,
    ownerId,
    reminded: !release,
    status,
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (result === 0) {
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

  const due = await db.orm.public.VerificationRequest.where({
    completedAt: null,
  })
    .where((r) => r.activityAt.lte(new Date(now.getTime() - 4 * day)))
    .where((r) => and(r.ownerId.isNotNull(), r.status.neq("revision")))
    .orderBy((r) => r.id.asc())
    .all();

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
  const applicant = await db.orm.public.User.select("id")
    .where({
      ...active,
      id: BigInt(input.applicantId),
      institutionId: BigInt(input.institutionId),
    })
    .first();

  if (!applicant) {
    return false;
  }

  await db.orm.public.VerificationRequest.create({
    applicantId: applicant.id,
    city: input.city,
    companyName: input.companyName,
    duplicates: [...input.duplicates],
    events: (e) =>
      e.create({
        action: "submit",
        actorId: applicant.id,
        newValues: { status: "submitted" },
        previousValues: {},
      }),
    industry: input.industry,
    institutionId: BigInt(input.institutionId),
    kind: input.kind,
    missing: input.required.filter((item) => !input.provided.includes(item)),
    organizationType: input.organizationType,
    province: input.province,
    reference: input.reference,
  });

  return true;
};

const queueRowView = (
  row: {
    city: string;
    companyName: string;
    completedAt: Date | null;
    duplicates: readonly (string | null)[] | null;
    industry: string;
    kind: VerificationQueueKind;
    missing: readonly (string | null)[] | null;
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
        ...(row.duplicates?.filter((item): item is string => item !== null) ??
          []),
        ...(duplicateNames.get(row.reference) ?? []),
      ]),
    ],
    industry: row.industry,
    kind: row.kind,
    missing: row.missing?.filter((item): item is string => item !== null) ?? [],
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

  const { kind, status: statusFilter, assigned, date } = filters;

  const mineCount = await db.orm.public.VerificationRequest.where(
    mine
  ).aggregate((a) => ({ total: a.count() }));

  const view: VerificationQueueView["view"] =
    filters.view ?? (mineCount.total > 0 ? "mine" : "unassigned");

  const start = date === undefined ? 0 : Date.parse(`${date}T00:00:00+08:00`);

  const auditors = await db.orm.public.User.select("id", "name")
    .where({ ...active, institutionId, role: "auditor" })
    .orderBy((u) => u.name.asc())
    .all();

  const rows = await db.orm.public.VerificationRequest.select(
    "city",
    "companyName",
    "completedAt",
    "duplicates",
    "industry",
    "kind",
    "missing",
    "organizationType",
    "ownerId",
    "province",
    "reference",
    "status",
    "submittedAt"
  )
    .where({ institutionId })
    .with((q) => {
      switch (view) {
        case "completed": {
          return q.where((r) => r.completedAt.isNotNull());
        }

        case "mine": {
          return q.where(mine);
        }

        case "resubmitted": {
          return q.where({ status: "resubmitted" });
        }

        case "revision": {
          return q.where({ status: "revision" });
        }

        case "unassigned": {
          return q
            .where({ completedAt: null, ownerId: null })
            .where((r) => r.status.neq("revision"));
        }

        case "all": {
          return q;
        }

        default: {
          return q;
        }
      }
    })
    .with((q) => kind !== undefined && q.where({ kind }))
    .with(
      (q) => statusFilter !== undefined && q.where({ status: statusFilter })
    )
    .with(
      (q) => assigned !== undefined && q.where({ ownerId: BigInt(assigned) })
    )
    .with(
      (q) =>
        date !== undefined &&
        q.where((r) =>
          and(
            r.submittedAt.gte(new Date(start)),
            r.submittedAt.lt(new Date(start + day))
          )
        )
    )
    .orderBy([(r) => r.submittedAt.asc(), (r) => r.id.asc()])
    .all();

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

export const adminVerificationAssignments = async (
  db: DatabaseClient,
  input: { actor: Actor; search?: string | undefined }
) => {
  const admin = await principal(db, input.actor);

  if (!admin) {
    return {
      auditors: [],
      requests: [],
    } satisfies AdminVerificationAssignments;
  }

  const institutionId = await resolveInstitutionId(db, admin);

  if (institutionId === null) {
    return {
      auditors: [],
      requests: [],
    } satisfies AdminVerificationAssignments;
  }

  const search = input.search ?? "";

  const auditors = await db.orm.public.User.select("id", "name")
    .where({ ...active, institutionId, role: "auditor" })
    .orderBy((u) => u.name.asc())
    .all();

  const requests = await db.orm.public.VerificationRequest.select(
    "companyName",
    "ownerId",
    "reference",
    "status"
  )
    .where({ completedAt: null, institutionId })
    .with(
      (q) => search !== "" && q.where((r) => r.companyName.ilike(`%${search}%`))
    )
    .orderBy([(r) => r.submittedAt.asc(), (r) => r.id.asc()])
    .all();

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
      : await db.orm.public.User.select("id", "name")
          .where((u) => u.id.in(ownerIds))
          .all();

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
  const evidence = await db.orm.public.CompanyDocument.select("id")
    .where((d) => d.file.some((f) => f.storageKey.eq(storageKey)))
    .first();

  return evidence !== null;
};
