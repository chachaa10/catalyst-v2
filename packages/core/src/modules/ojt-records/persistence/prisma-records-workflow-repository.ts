import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type {
  PlacementProgress,
  RecordsWorkflowRepositoryContract,
  WarReportRow,
} from "@core/modules/ojt-records/application/ports/records-workflow-repository";
import type {
  NarrativeDecision,
  WarDayInput,
  WarDecision,
} from "@core/modules/ojt-records/domain/records-workflow";
import {
  endOfWeek,
  hoursGate,
  weekMinutes,
  weekNumberFor,
} from "@core/modules/ojt-records/domain/records-workflow";
import type { Actor } from "@core/shared/actor";
import {
  AppError,
  conflictError as appConflictError,
  databaseError,
  notFoundError as appNotFoundError,
  validationError as appValidationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const failWith = (error: AppError) =>
  new Error(error.message, { cause: error });

const conflictError = (message: string) => failWith(appConflictError(message));

const notFoundError = (message: string) => failWith(appNotFoundError(message));

const validationError = (message: string) =>
  failWith(appValidationError(message));

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  if (cause instanceof AppError) {
    return cause;
  }

  const detail = cause instanceof Error ? cause.message : "";

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const requireBigInt = (value: string, message: string) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(message);
  }

  return parsed;
};

const actorBigInt = (actor: Actor) => toBigIntId(actor.userId);

const dateOnly = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60_000);

const minutesOfDay = (date: Date) =>
  date.getUTCHours() * 60 + date.getUTCMinutes();

const computedMinutes = (row: {
  breakMinutes: number;
  timeIn: Date;
  timeOut: Date;
}) =>
  Math.max(
    0,
    Math.round((row.timeOut.getTime() - row.timeIn.getTime()) / 60_000) -
      row.breakMinutes
  );

const netOf = (row: {
  breakMinutes: number;
  renderedMinutes: number | null;
  timeIn: Date;
  timeOut: Date;
}) => row.renderedMinutes ?? computedMinutes(row);

const weekStartOf = (value: string | Date) => dateOnly(new Date(value));

const fileSelect = {
  checksumSha256: true,
  id: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
  uploadedById: true,
} as const;

type FileRecord = Prisma.FileGetPayload<{ select: typeof fileSelect }>;

const resolveFile = async (client: TransactionClient, slug: string) => {
  const file = await client.file.findUnique({
    select: fileSelect,
    where: { slug },
  });

  if (file === null) {
    throw validationError("Choose the file again.");
  }

  return file;
};

const requireOwnedCleanFile = async (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => {
  const file = await resolveFile(client, input.slug);

  if (file.uploadedById !== input.uploaderId) {
    throw validationError("Each file must belong to you.");
  }

  if (file.scanStatus !== "clean") {
    throw conflictError("The file is not ready for review.");
  }

  return file;
};

const placementCoreSelect = {
  adviser: { select: { id: true, name: true } },
  adviserId: true,
  application: { select: { slug: true } },
  applicationId: true,
  carryOverMinutes: true,
  company: { select: { registeredName: true, slug: true } },
  companyId: true,
  confirmedAt: true,
  enrollment: {
    select: {
      id: true,
      programId: true,
      sectionId: true,
      termId: true,
    },
  },
  enrollmentId: true,
  externalRequestId: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  program: {
    select: {
      abbreviation: true,
      id: true,
      institutionId: true,
      requiredHoursDefault: true,
    },
  },
  programId: true,
  requiredHoursSnapshot: true,
  section: { select: { generatedName: true, id: true } },
  sectionId: true,
  slug: true,
  source: true,
  status: true,
  student: { select: { email: true, id: true, name: true } },
  studentId: true,
  supervisorName: true,
} as const;

type PlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof placementCoreSelect;
}>;

const approvedMinutesFor = async (
  client: TransactionClient,
  placement: PlacementRecord
) => {
  const rows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId: placement.id, status: "approved" },
  });

  return (
    placement.carryOverMinutes +
    rows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0)
  );
};

const targetMinutesOf = (placement: PlacementRecord) =>
  placement.requiredHoursSnapshot > 0
    ? placement.requiredHoursSnapshot * 60
    : null;

const activePlacementFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placement = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementCoreSelect,
    where: { status: "active", studentId },
  });

  if (placement === null) {
    throw conflictError("The student holds no active placement.");
  }

  return placement;
};

const queueStudentNotice = async (
  client: TransactionClient,
  input: {
    relatedId: string;
    relatedType: string;
    student: { email: string; id: bigint };
    template: (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];
    variables: Record<string, string>;
  }
) => {
  const event = studentNoticeEvent({
    recipient: { email: input.student.email, userId: String(input.student.id) },
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  });

  await appendNoticeOutbox(client, { payload: event.payload });
};

const notesFor = (input: {
  kind?: string | undefined;
  outsideCompanyAddress?: string | null;
  outsideCompanyName?: string | null;
  revision: number;
  route?: string | null;
}) => {
  const params = new URLSearchParams();

  if (input.kind !== undefined) {
    params.set("kind", input.kind);
  }

  params.set("revision", String(input.revision));

  if (input.route !== undefined && input.route !== null) {
    params.set("route", input.route);
  }

  if (
    input.outsideCompanyName !== undefined &&
    input.outsideCompanyName !== null
  ) {
    params.set("outsideName", input.outsideCompanyName);
  }

  if (
    input.outsideCompanyAddress !== undefined &&
    input.outsideCompanyAddress !== null
  ) {
    params.set("outsideAddress", input.outsideCompanyAddress);
  }

  return params.toString();
};

const paramsOf = (notes: string | null) => new URLSearchParams(notes ?? "");

const revisionOfNotes = (notes: string | null) => {
  const parsed = Number(paramsOf(notes).get("revision"));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

const ensureRequirement = async (
  client: TransactionClient,
  input: {
    createdById: bigint;
    name: string;
    placement: PlacementRecord;
    slug: string;
    stage: "completion" | "pre_deployment";
    termId: bigint | null;
  }
) => {
  const existing = await client.requirement.findUnique({
    select: { id: true },
    where: { slug: input.slug },
  });

  if (existing !== null) {
    return existing;
  }

  const scope: Prisma.RequirementCreateInput = {
    createdBy: { connect: { id: input.createdById } },
    name: input.name,
    slug: input.slug,
    stage: input.stage,
  };

  if (input.termId !== null) {
    scope.scopeTerm = { connect: { id: input.termId } };
  }

  scope.scopeProgram = { connect: { id: input.placement.programId } };

  if (input.placement.sectionId !== null) {
    scope.scopeSection = { connect: { id: input.placement.sectionId } };
  }

  return await client.requirement.create({ data: scope, select: { id: true } });
};

const narrativeRequirementSlug = (placementSlug: string) =>
  `narrative-report-${placementSlug}`;

const appendVersions = async (
  client: TransactionClient,
  input: {
    files: { fileId: bigint; kind?: string | undefined }[];
    notes: Omit<Parameters<typeof notesFor>[0], "kind">;
    submissionId: bigint;
    uploadedById: bigint;
  }
) => {
  const latest = await client.documentSubmissionVersion.findFirst({
    orderBy: { versionNo: "desc" },
    select: { versionNo: true },
    where: { submissionId: input.submissionId },
  });

  await client.documentSubmissionVersion.updateMany({
    data: { isCurrent: false },
    where: { submissionId: input.submissionId },
  });

  const baseVersion = latest?.versionNo ?? 0;

  await Promise.all(
    input.files.map(
      async (file, index) =>
        await client.documentSubmissionVersion.create({
          data: {
            fileId: file.fileId,
            slug: randomUUID(),
            submissionId: input.submissionId,
            submissionNotes: notesFor({ ...input.notes, kind: file.kind }),
            uploadedById: input.uploadedById,
            versionNo: baseVersion + index + 1,
          },
        })
    )
  );
};

const submissionSelect = {
  createdAt: true,
  documentSubmissionVersions: {
    orderBy: { versionNo: "asc" },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      fileId: true,
      id: true,
      submissionNotes: true,
      versionNo: true,
    },
  },
  id: true,
  placement: { select: placementCoreSelect },
  requirement: { select: { slug: true } },
  reviewFeedback: true,
  reviewedAt: true,
  reviewedById: true,
  slug: true,
  status: true,
  studentId: true,
  submittedAt: true,
  updatedAt: true,
} as const;

type SubmissionRecord = Prisma.DocumentSubmissionGetPayload<{
  select: typeof submissionSelect;
}>;

type VersionRecord = SubmissionRecord["documentSubmissionVersions"][number];

const revisionGroupsOf = (versions: VersionRecord[]) => {
  const groups = new Map<number, VersionRecord[]>();

  for (const version of versions) {
    const revision = revisionOfNotes(version.submissionNotes);
    const group = groups.get(revision) ?? [];

    group.push(version);
    groups.set(revision, group);
  }

  return [...groups.entries()]
    .toSorted((left, right) => left[0] - right[0])
    .map(([revision, group]) => ({ group, revision }));
};

const latestRevisionOf = (record: SubmissionRecord) => {
  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const last = groups.at(-1);

  return last?.revision ?? 0;
};

const readSubmission = async (client: TransactionClient, slug: string) => {
  const record = await client.documentSubmission.findUnique({
    select: submissionSelect,
    where: { slug },
  });

  if (record === null) {
    throw notFoundError("Submission not found.");
  }

  return record;
};

const findSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) =>
  await client.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: submissionSelect,
    where: {
      placementId: input.placementId,
      requirement: { slug: input.requirementSlug },
    },
  });

const narrativeStatusOf: (
  status: string
) => "accepted" | "in_review" | "returned" = (status) => {
  if (status === "approved") {
    return "accepted";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

const toNarrativeRow = (record: SubmissionRecord, approvedMinutes: number) => {
  const status: "accepted" | "in_review" | "returned" = narrativeStatusOf(
    record.status
  );

  const latest = Math.max(
    0,
    ...record.documentSubmissionVersions.map((version) => version.versionNo)
  );

  const accepted = status === "accepted";

  return {
    decidedAt: record.reviewedAt?.toISOString() ?? null,
    documentId: record.documentSubmissionVersions.at(-1)?.file.slug ?? "",
    id: record.slug,
    recordedMinutes: accepted ? approvedMinutes : null,
    returnReason: status === "returned" ? record.reviewFeedback : null,
    revision: latest,
    status,
    submittedAt: (record.submittedAt ?? record.createdAt).toISOString(),
    targetMinutes: accepted ? targetMinutesOf(record.placement) : null,
  };
};

const warStatusOf: (status: string) => "in_review" | "recorded" | "returned" = (
  status
) => {
  if (status === "approved") {
    return "recorded";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  return "in_review";
};

const warRowOf = (input: {
  minutes: number | null;
  record: {
    reviewFeedback: string | null;
    reviewedAt: Date | null;
    slug: string;
    status: string;
    submittedAt: Date | null;
    supportingFile: FileRecord | null;
    weekStartDate: Date;
  };
  studentName: string;
}) => {
  const status: "recorded" | "returned" | "in_review" = warStatusOf(
    input.record.status
  );

  return {
    contentSha256: input.record.supportingFile?.checksumSha256 ?? "",
    decidedAt: input.record.reviewedAt?.toISOString() ?? null,
    documentId: input.record.supportingFile?.slug ?? "",
    id: input.record.slug,
    recordedMinutes: status === "recorded" ? input.minutes : null,
    reportId: input.record.slug,
    returnReason: status === "returned" ? input.record.reviewFeedback : null,
    revision: 1,
    status,
    studentName: input.studentName,
    submittedAt: (input.record.submittedAt ?? new Date()).toISOString(),
    weekStart: input.record.weekStartDate.toISOString(),
  };
};

const weeklySelect = {
  id: true,
  placement: {
    select: {
      adviserId: true,
      confirmedAt: true,
      id: true,
      officialStartDate: true,
      slug: true,
      student: { select: { email: true, id: true, name: true } },
    },
  },
  reviewFeedback: true,
  reviewedAt: true,
  reviewedById: true,
  slug: true,
  status: true,
  submittedAt: true,
  supportingFile: { select: fileSelect },
  updatedAt: true,
  weekEndDate: true,
  weekStartDate: true,
} as const;

const weekMinutesIn = async (
  client: TransactionClient,
  input: { placementId: bigint; weekEnd: Date; weekStart: Date }
) => {
  const rows = await client.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      timeIn: true,
      timeOut: true,
    },
    where: {
      placementId: input.placementId,
      status: "approved",
      workDate: { gte: input.weekStart, lte: input.weekEnd },
    },
  });

  return rows.reduce((total, row) => total + netOf(row), 0);
};

const dayTimes = (day: WarDayInput) => {
  const base = dateOnly(new Date(day.workDate));
  const [first] = day.ranges;

  if (first !== undefined) {
    const rangeMinutes = day.ranges.reduce(
      (total, range) => total + (range.endMinute - range.startMinute),
      0
    );

    return {
      breakMinutes: Math.max(0, rangeMinutes - day.netMinutes),
      timeIn: addMinutes(base, first.startMinute),
      timeOut: addMinutes(base, first.endMinute),
    };
  }

  return {
    breakMinutes: 0,
    timeIn: base,
    timeOut: addMinutes(base, day.netMinutes),
  };
};

interface DecideNarrativeInput {
  actor: Actor;
  decision: NarrativeDecision;
  reason: string;
  submissionId: string;
}

const decideNarrativeTx = async (
  tx: TransactionClient,
  input: DecideNarrativeInput
) => {
  const record = await readSubmission(tx, input.submissionId);

  if (!record.requirement.slug.startsWith("narrative-report")) {
    throw notFoundError("Report not found.");
  }

  const actorId = actorBigInt(input.actor);

  if (
    actorId === null ||
    record.placement.adviserId === null ||
    record.placement.adviserId !== actorId
  ) {
    throw notFoundError("Report not found.");
  }

  if (record.status !== "submitted" && record.status !== "under_review") {
    throw conflictError("The report holds a decision.");
  }

  const { placement } = record;
  const now = new Date();

  if (input.decision === "return") {
    await tx.documentSubmission.update({
      data: {
        reviewFeedback: input.reason,
        reviewedAt: now,
        reviewedById: actorId,
        status: "needs_revision",
      },
      where: { id: record.id },
    });
    await appendAuditRow(tx, {
      action: "narrative.return",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { revision: latestRevisionOf(record) },
      outcome: "done",
      reason: input.reason,
      targetId: record.slug,
      targetType: "document_submission",
    });
    await queueStudentNotice(tx, {
      relatedId: record.slug,
      relatedType: "document_submission",
      student: placement.student,
      template: studentNoticeTemplates.narrativeReturned,
      variables: { reason: input.reason, status: "returned" },
    });

    return toNarrativeRow(await readSubmission(tx, record.slug), 0);
  }

  const recordedMinutes = await approvedMinutesFor(tx, placement);
  const targetMinutes = targetMinutesOf(placement);
  const gate = hoursGate({ recordedMinutes, targetMinutes });

  if (!gate.open) {
    throw conflictError(gate.reason ?? "The report cannot be accepted.");
  }

  if (placement.status !== "active") {
    throw conflictError("The placement is not active.");
  }

  const latestVersion = record.documentSubmissionVersions.at(-1);

  await tx.documentSubmission.update({
    data: {
      approvedVersionId: latestVersion?.id ?? null,
      reviewFeedback: null,
      reviewedAt: now,
      reviewedById: actorId,
      status: "approved",
    },
    where: { id: record.id },
  });
  await tx.placement.update({
    data: { completedAt: now, status: "completed" },
    where: { id: placement.id },
  });
  await appendAuditRow(tx, {
    action: "narrative.accept",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { recordedMinutes, targetMinutes },
    outcome: "done",
    targetId: record.slug,
    targetType: "document_submission",
  });
  await queueStudentNotice(tx, {
    relatedId: record.slug,
    relatedType: "document_submission",
    student: placement.student,
    template: studentNoticeTemplates.narrativeAccepted,
    variables: { status: "accepted" },
  });

  return toNarrativeRow(await readSubmission(tx, record.slug), recordedMinutes);
};

interface DecideWarInput {
  actor: Actor;
  decision: WarDecision;
  reason: string;
  recordedMinutes: number | null;
  submissionId: string;
}

const decideWarTx = async (tx: TransactionClient, input: DecideWarInput) => {
  const record = await tx.weeklyReport.findUnique({
    select: weeklySelect,
    where: { slug: input.submissionId },
  });

  if (record === null) {
    throw notFoundError("Signed report not found.");
  }

  const actorId = actorBigInt(input.actor);

  if (
    actorId === null ||
    record.placement.adviserId === null ||
    record.placement.adviserId !== actorId
  ) {
    throw notFoundError("Signed report not found.");
  }

  if (record.status === "approved") {
    throw conflictError("The report already counts.");
  }

  if (record.status !== "submitted") {
    throw conflictError("The report is not under review.");
  }

  const now = new Date();
  const placementId = record.placement.id;

  if (input.decision === "return") {
    await tx.weeklyReport.update({
      data: {
        reviewFeedback: input.reason,
        reviewedAt: now,
        reviewedById: actorId,
        status: "needs_revision",
      },
      where: { id: record.id },
    });
    await tx.timeRecord.updateMany({
      data: {
        reviewReason: input.reason,
        reviewedAt: now,
        reviewedById: actorId,
        status: "needs_revision",
      },
      where: {
        placementId,
        status: "draft",
        workDate: { gte: record.weekStartDate, lte: record.weekEndDate },
      },
    });
    await appendAuditRow(tx, {
      action: "weekly_report.return",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { revision: 1 },
      outcome: "done",
      reason: input.reason,
      targetId: record.slug,
      targetType: "weekly_report",
    });
    await queueStudentNotice(tx, {
      relatedId: record.slug,
      relatedType: "weekly_report",
      student: record.placement.student,
      template: studentNoticeTemplates.warReturned,
      variables: {
        reason: input.reason,
        status: "returned",
        week: String(
          weekNumberFor(
            record.placement.officialStartDate ?? record.placement.confirmedAt,
            record.weekStartDate
          )
        ),
      },
    });
  } else {
    await tx.weeklyReport.update({
      data: {
        reviewFeedback: null,
        reviewedAt: now,
        reviewedById: actorId,
        status: "approved",
      },
      where: { id: record.id },
    });
    await tx.timeRecord.updateMany({
      data: { reviewedAt: now, reviewedById: actorId, status: "approved" },
      where: {
        placementId,
        status: { in: ["draft", "needs_revision"] },
        workDate: { gte: record.weekStartDate, lte: record.weekEndDate },
      },
    });
    await appendAuditRow(tx, {
      action: "weekly_report.record",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { recordedMinutes: input.recordedMinutes },
      outcome: "done",
      targetId: record.slug,
      targetType: "weekly_report",
    });
    await queueStudentNotice(tx, {
      relatedId: record.slug,
      relatedType: "weekly_report",
      student: record.placement.student,
      template: studentNoticeTemplates.warRecorded,
      variables: {
        minutes: String(input.recordedMinutes ?? 0),
        status: "recorded",
        week: String(
          weekNumberFor(
            record.placement.officialStartDate ?? record.placement.confirmedAt,
            record.weekStartDate
          )
        ),
      },
    });
  }

  const updated = await tx.weeklyReport.findUniqueOrThrow({
    select: weeklySelect,
    where: { id: record.id },
  });

  const minutes = await weekMinutesIn(tx, {
    placementId,
    weekEnd: updated.weekEndDate,
    weekStart: updated.weekStartDate,
  });

  return warRowOf({
    minutes,
    record: updated,
    studentName: record.placement.student.name,
  });
};

const saveWarDraftTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"saveWarDraft">
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const placement = await activePlacementFor(tx, studentId);
  const weekStart = weekStartOf(input.weekStart);
  const weekEnd = endOfWeek(weekStart);

  const overlap = await tx.weeklyReport.findFirst({
    select: { weekStartDate: true },
    where: {
      placementId: placement.id,
      weekEndDate: { gte: weekStart },
      weekStartDate: { lte: weekEnd },
    },
  });

  if (
    overlap !== null &&
    overlap.weekStartDate.getTime() !== weekStart.getTime()
  ) {
    throw conflictError("The week overlaps another report.");
  }

  const existing = await tx.weeklyReport.findUnique({
    select: { id: true, slug: true, status: true },
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate: weekStart,
      },
    },
  });

  if (existing?.status === "submitted") {
    throw conflictError("The adviser holds the signed copy.");
  }

  if (existing?.status === "approved") {
    throw conflictError("The report already counts.");
  }

  const locked = await tx.timeRecord.findFirst({
    select: { id: true },
    where: {
      placementId: placement.id,
      status: { in: ["submitted", "approved", "rejected"] },
      workDate: { gte: weekStart, lte: weekEnd },
    },
  });

  if (locked !== null) {
    throw conflictError("A signed copy is on file for this week.");
  }

  const weekly =
    existing === null
      ? await tx.weeklyReport.create({
          data: {
            placementId: placement.id,
            slug: randomUUID(),
            status: "draft",
            studentId,
            summary: "",
            weekEndDate: weekEnd,
            weekStartDate: weekStart,
          },
          select: { id: true, slug: true },
        })
      : await tx.weeklyReport.update({
          data: { status: "draft", weekEndDate: weekEnd },
          select: { id: true, slug: true },
          where: { id: existing.id },
        });

  await tx.timeRecord.deleteMany({
    where: {
      placementId: placement.id,
      status: { in: ["draft", "needs_revision"] },
      workDate: { gte: weekStart, lte: weekEnd },
    },
  });

  const createdDays = await Promise.all(
    input.days.map(async (day) => {
      const workDate = dateOnly(new Date(day.workDate));

      const journal = await tx.dailyJournal.upsert({
        create: {
          accomplishments: day.accomplishments.trim(),
          journalDate: workDate,
          placementId: placement.id,
          slug: randomUUID(),
          status: "saved",
          studentId,
        },
        select: { id: true },
        update: {
          accomplishments: day.accomplishments.trim(),
          status: "saved",
        },
        where: {
          placementId_journalDate: {
            journalDate: workDate,
            placementId: placement.id,
          },
        },
      });

      const times = dayTimes(day);

      const created = await tx.timeRecord.create({
        data: {
          breakMinutes: times.breakMinutes,
          journalId: journal.id,
          placementId: placement.id,
          renderedMinutes: day.netMinutes,
          slug: randomUUID(),
          status: "draft",
          studentId,
          timeIn: times.timeIn,
          timeOut: times.timeOut,
          workDate,
        },
        select: { slug: true },
      });

      return { id: created.slug, workDate: day.workDate };
    })
  );

  await appendAuditRow(tx, {
    action: "weekly_report.draft",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      dayCount: input.days.length,
      weekStart: weekStart.toISOString(),
      weeklyMinutes: weekMinutes(input.days),
    },
    outcome: "done",
    targetId: weekly.slug,
    targetType: "weekly_report",
  });

  return {
    days: input.days.map((day, index) => ({
      ...day,
      id: createdDays[index]?.id ?? day.workDate,
    })),
    draftUpdatedAt: new Date().toISOString(),
    weekEnd: weekEnd.toISOString(),
    weekNumber: weekNumberFor(
      placement.officialStartDate ?? placement.confirmedAt,
      weekStart
    ),
    weekStart: weekStart.toISOString(),
    weeklyMinutes: weekMinutes(input.days),
  } satisfies WarReportRow;
};

const submitSignedWarTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitSignedWar">
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const placement = await activePlacementFor(tx, studentId);

  const file = await requireOwnedCleanFile(tx, {
    slug: input.documentId,
    uploaderId: studentId,
  });

  if (
    file.checksumSha256 !== null &&
    file.checksumSha256 !== input.contentSha256
  ) {
    throw validationError("The file hash does not match the signed report.");
  }

  if (file.checksumSha256 === null) {
    await tx.file.update({
      data: { checksumSha256: input.contentSha256 },
      where: { id: file.id },
    });
  }

  const weekStart = weekStartOf(input.weekStart);
  const weekEnd = endOfWeek(weekStart);

  const duplicate = await tx.weeklyReport.findFirst({
    orderBy: { submittedAt: "desc" },
    select: weeklySelect,
    where: {
      placementId: placement.id,
      supportingFile: {
        checksumSha256: input.contentSha256,
      },
    },
  });

  if (duplicate !== null) {
    if (duplicate.weekStartDate.getTime() === weekStart.getTime()) {
      return warRowOf({
        minutes: null,
        record: duplicate,
        studentName: placement.student.name,
      });
    }

    throw conflictError(
      "This signed report is already on file for another week. It counts once."
    );
  }

  const overlap = await tx.weeklyReport.findFirst({
    select: { weekStartDate: true },
    where: {
      placementId: placement.id,
      weekEndDate: { gte: weekStart },
      weekStartDate: { lte: weekEnd },
    },
  });

  if (
    overlap !== null &&
    overlap.weekStartDate.getTime() !== weekStart.getTime()
  ) {
    throw conflictError("The week overlaps another report.");
  }

  const existing = await tx.weeklyReport.findUnique({
    select: { id: true, status: true },
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate: weekStart,
      },
    },
  });

  if (existing?.status === "approved") {
    throw conflictError("The report already counts.");
  }

  if (existing?.status === "submitted") {
    throw conflictError("The adviser holds the signed copy.");
  }

  const now = new Date();

  const weekly =
    existing === null
      ? await tx.weeklyReport.create({
          data: {
            placementId: placement.id,
            slug: randomUUID(),
            status: "submitted",
            studentId,
            submittedAt: now,
            summary: "",
            supportingFileId: file.id,
            weekEndDate: weekEnd,
            weekStartDate: weekStart,
          },
          select: weeklySelect,
        })
      : await tx.weeklyReport.update({
          data: {
            reviewFeedback: null,
            reviewedAt: null,
            reviewedById: null,
            status: "submitted",
            submittedAt: now,
            supportingFileId: file.id,
          },
          select: weeklySelect,
          where: { id: existing.id },
        });

  await appendAuditRow(tx, {
    action: "weekly_report.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      contentSha256: input.contentSha256,
      revision: 1,
      weekStart: weekStart.toISOString(),
    },
    outcome: "done",
    targetId: weekly.slug,
    targetType: "weekly_report",
  });

  return warRowOf({
    minutes: null,
    record: weekly,
    studentName: placement.student.name,
  });
};

const submitNarrativeTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"submitNarrative">
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const placement = await activePlacementFor(tx, studentId);

  if (placement.slug !== input.placementId) {
    throw notFoundError("Placement not found.");
  }

  const recordedMinutes = await approvedMinutesFor(tx, placement);
  const targetMinutes = targetMinutesOf(placement);
  const gate = hoursGate({ recordedMinutes, targetMinutes });

  if (!gate.open) {
    throw conflictError(gate.reason ?? "The report cannot be submitted.");
  }

  const file = await requireOwnedCleanFile(tx, {
    slug: input.documentId,
    uploaderId: studentId,
  });

  const requirement = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Narrative report",
    placement,
    slug: narrativeRequirementSlug(placement.slug),
    stage: "completion",
    termId: placement.enrollment?.termId ?? null,
  });

  const existing = await findSubmissionFor(tx, {
    placementId: placement.id,
    requirementSlug: narrativeRequirementSlug(placement.slug),
  });

  if (
    existing !== null &&
    (existing.status === "submitted" ||
      existing.status === "under_review" ||
      existing.status === "approved")
  ) {
    throw conflictError(
      "A report on file waits for the adviser or holds an acceptance."
    );
  }

  const now = new Date();

  if (existing === null) {
    const created = await tx.documentSubmission.create({
      data: {
        placementId: placement.id,
        requirementId: requirement.id,
        slug: randomUUID(),
        status: "submitted",
        studentId,
        submittedAt: now,
      },
      select: { id: true, slug: true },
    });

    await appendVersions(tx, {
      files: [{ fileId: file.id }],
      notes: { revision: 1 },
      submissionId: created.id,
      uploadedById: studentId,
    });
    await appendAuditRow(tx, {
      action: "narrative.submit",
      actorId: input.actorId,
      actorRole: "student",
      metadata: { recordedMinutes, targetMinutes },
      outcome: "done",
      targetId: created.slug,
      targetType: "document_submission",
    });

    return toNarrativeRow(await readSubmission(tx, created.slug), 0);
  }

  const revision =
    Math.max(
      0,
      ...existing.documentSubmissionVersions.map((version) => version.versionNo)
    ) + 1;

  await tx.documentSubmission.update({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: now,
    },
    where: { id: existing.id },
  });
  await appendVersions(tx, {
    files: [{ fileId: file.id }],
    notes: { revision },
    submissionId: existing.id,
    uploadedById: studentId,
  });
  await appendAuditRow(tx, {
    action: "narrative.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { recordedMinutes, revision, targetMinutes },
    outcome: "done",
    targetId: existing.slug,
    targetType: "document_submission",
  });

  return toNarrativeRow(await readSubmission(tx, existing.slug), 0);
};

const getProgressFor = async (
  client: TransactionClient,
  input: WorkflowInput<"getProgress">
) => {
  const placement = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { slug: input.placementId },
  });

  if (placement === null) {
    return null;
  }

  const actorId = actorBigInt(input.actor);

  const scoped =
    input.actor.role === "admin" ||
    (actorId !== null && placement.adviserId === actorId) ||
    placement.studentId === actorId;

  if (!scoped) {
    return null;
  }

  const drafts = await client.timeRecord.findMany({
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      timeIn: true,
      timeOut: true,
    },
    where: { placementId: placement.id, status: "draft" },
  });

  const progress: PlacementProgress = {
    completionStatus: placement.status === "completed" ? "completed" : null,
    hours: {
      recordedMinutes: await approvedMinutesFor(client, placement),
      targetMinutes: targetMinutesOf(placement),
    },
    placementId: placement.slug,
    studentName: placement.student.name,
    weeklyMinutes: drafts.reduce((total, row) => total + netOf(row), 0),
  };

  return progress;
};

const listNarrativesFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listNarratives">
) => {
  const actorId = actorBigInt(input.actor);
  const placementWhere: Prisma.PlacementWhereInput = {};

  const statuses: SubmissionRecord["status"][] = [
    "submitted",
    "under_review",
    "needs_revision",
    "rejected",
    "approved",
  ];

  if (input.actor.role === "adviser") {
    if (actorId !== null) {
      placementWhere.adviserId = actorId;
    }

    statuses.splice(0, statuses.length, "submitted", "under_review");
  } else if (input.actor.role === "student" && actorId !== null) {
    placementWhere.studentId = actorId;
  }

  const records = await client.documentSubmission.findMany({
    orderBy: { submittedAt: "asc" },
    select: submissionSelect,
    where: {
      placement: placementWhere,
      requirement: { slug: { startsWith: "narrative-report" } },
      status: { in: statuses },
    },
  });

  const placementById = new Map(
    records.map((record) => [record.placement.id, record.placement] as const)
  );

  const minuteEntries = await Promise.all(
    [...placementById.entries()].map(
      async ([placementId, placement]) =>
        [placementId, await approvedMinutesFor(client, placement)] as const
    )
  );

  const minutesByPlacement = new Map(minuteEntries);

  return records.map((record) =>
    toNarrativeRow(record, minutesByPlacement.get(record.placement.id) ?? 0)
  );
};

const listWarQueueFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listWarQueue">
) => {
  const actorId = actorBigInt(input.actor);
  const placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser" && actorId !== null) {
    placementWhere.adviserId = actorId;
  } else if (input.actor.role === "student" && actorId !== null) {
    placementWhere.studentId = actorId;
  }

  const records = await client.weeklyReport.findMany({
    orderBy: { submittedAt: "asc" },
    select: weeklySelect,
    where: { placement: placementWhere, status: "submitted" },
  });

  return records.map((record) => ({
    ...warRowOf({
      minutes: null,
      record,
      studentName: record.placement.student.name,
    }),
    placementId: record.placement.slug,
  }));
};

const listWarReportsFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listWarReports">
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const placement = await activePlacementFor(client, studentId);

  const records = await client.weeklyReport.findMany({
    orderBy: { weekStartDate: "asc" },
    select: {
      slug: true,
      status: true,
      updatedAt: true,
      weekEndDate: true,
      weekStartDate: true,
    },
    where: { placementId: placement.id },
  });

  const timeRows = await client.timeRecord.findMany({
    orderBy: { workDate: "asc" },
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      slug: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: {
      placementId: placement.id,
      status: { not: "voided" },
    },
  });

  const journals = await client.dailyJournal.findMany({
    select: { accomplishments: true, journalDate: true },
    where: { deletedAt: null, placementId: placement.id },
  });

  const journalByDate = new Map(
    journals.map((row) => [
      dateOnly(row.journalDate).toISOString(),
      row.accomplishments,
    ])
  );

  return records.map((record) => {
    const days = timeRows
      .filter(
        (row) =>
          row.workDate.getTime() >= record.weekStartDate.getTime() &&
          row.workDate.getTime() <= record.weekEndDate.getTime()
      )
      .map((row) => ({
        accomplishments:
          journalByDate.get(dateOnly(row.workDate).toISOString()) ?? "",
        id: row.slug,
        netMinutes: netOf(row),
        ranges: [
          {
            endMinute: minutesOfDay(row.timeOut),
            startMinute: minutesOfDay(row.timeIn),
          },
        ],
        workDate: row.workDate.toISOString(),
      }));

    return {
      days,
      draftUpdatedAt:
        record.status === "draft" || record.status === "needs_revision"
          ? record.updatedAt.toISOString()
          : null,
      weekEnd: record.weekEndDate.toISOString(),
      weekNumber: weekNumberFor(
        placement.officialStartDate ?? placement.confirmedAt,
        record.weekStartDate
      ),
      weekStart: record.weekStartDate.toISOString(),
      weeklyMinutes: weekMinutes(days),
    };
  });
};

type WorkflowInput<K extends keyof RecordsWorkflowRepositoryContract> =
  Parameters<RecordsWorkflowRepositoryContract[K]>[0];

export const createPrismaRecordsWorkflowRepository = (db: Database) =>
  ({
    decideNarrative: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not save the report decision."),
        try: async () =>
          await db.$transaction(
            async (tx) => await decideNarrativeTx(tx, input)
          ),
      }),
    decideWar: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not save the report decision."),
        try: async () =>
          await db.$transaction(async (tx) => await decideWarTx(tx, input)),
      }),
    deleteJournalEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not delete the note."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "The student record is missing."
            );

            const entry = await tx.dailyJournal.findFirst({
              select: { id: true, slug: true },
              where: { deletedAt: null, slug: input.entryId, studentId },
            });

            if (entry === null) {
              throw notFoundError("Note not found.");
            }

            await tx.dailyJournal.update({
              data: { deletedAt: new Date(), deletedById: studentId },
              where: { id: entry.id },
            });
            await appendAuditRow(tx, {
              action: "journal.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: entry.slug,
              targetType: "daily_journal",
            });

            return { id: entry.slug };
          }),
      }),
    listJournal: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the notes."),
        try: async () => {
          const studentId = requireBigInt(
            input.actorId,
            "The student record is missing."
          );

          const entries = await db.dailyJournal.findMany({
            orderBy: [{ journalDate: "desc" }, { createdAt: "desc" }],
            select: {
              accomplishments: true,
              journalDate: true,
              slug: true,
              updatedAt: true,
            },
            where: { deletedAt: null, studentId },
          });

          return entries.map((entry) => ({
            body: entry.accomplishments,
            entryDate: entry.journalDate.toISOString(),
            id: entry.slug,
            updatedAt: entry.updatedAt.toISOString(),
          }));
        },
      }),
    saveJournalEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the note."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "The student record is missing."
            );

            const placement = await activePlacementFor(tx, studentId);
            const journalDate = dateOnly(new Date(input.entryDate));

            const entryId =
              input.entryId === null || input.entryId.trim().length === 0
                ? null
                : input.entryId;

            if (entryId !== null) {
              const owned = await tx.dailyJournal.findFirst({
                select: { id: true },
                where: { deletedAt: null, slug: entryId, studentId },
              });

              if (owned === null) {
                throw notFoundError("Note not found.");
              }

              const updated = await tx.dailyJournal.update({
                data: {
                  accomplishments: input.body,
                  journalDate,
                  status: "saved",
                },
                select: {
                  accomplishments: true,
                  journalDate: true,
                  slug: true,
                  updatedAt: true,
                },
                where: { id: owned.id },
              });

              return {
                body: updated.accomplishments,
                entryDate: updated.journalDate.toISOString(),
                id: updated.slug,
                updatedAt: updated.updatedAt.toISOString(),
              };
            }

            const saved = await tx.dailyJournal.upsert({
              create: {
                accomplishments: input.body,
                journalDate,
                placementId: placement.id,
                slug: randomUUID(),
                status: "saved",
                studentId,
              },
              select: {
                accomplishments: true,
                journalDate: true,
                slug: true,
                updatedAt: true,
              },
              update: { accomplishments: input.body, status: "saved" },
              where: {
                placementId_journalDate: {
                  journalDate,
                  placementId: placement.id,
                },
              },
            });

            return {
              body: saved.accomplishments,
              entryDate: saved.journalDate.toISOString(),
              id: saved.slug,
              updatedAt: saved.updatedAt.toISOString(),
            };
          }),
      }),
    deleteWarDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not delete the draft."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "The student record is missing."
            );

            const placement = await activePlacementFor(tx, studentId);
            const weekStart = weekStartOf(input.weekStart);

            const record = await tx.weeklyReport.findUnique({
              select: { id: true, slug: true, status: true },
              where: {
                placementId_weekStartDate: {
                  placementId: placement.id,
                  weekStartDate: weekStart,
                },
              },
            });

            if (record === null) {
              throw notFoundError("Draft not found.");
            }

            if (record.status === "submitted" || record.status === "approved") {
              throw conflictError(
                "A signed copy is on file. The draft stays in the history."
              );
            }

            await tx.timeRecord.deleteMany({
              where: {
                placementId: placement.id,
                status: { in: ["draft", "needs_revision"] },
                workDate: { gte: weekStart, lte: endOfWeek(weekStart) },
              },
            });
            await tx.weeklyReport.delete({ where: { id: record.id } });
            await appendAuditRow(tx, {
              action: "weekly_report.draft.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: record.slug,
              targetType: "weekly_report",
            });

            return { placementId: placement.slug };
          }),
      }),
    saveWarDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the draft."),
        try: async () =>
          await db.$transaction(async (tx) => await saveWarDraftTx(tx, input)),
      }),
    submitSignedWar: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not submit the signed report."),
        try: async () =>
          await db.$transaction(
            async (tx) => await submitSignedWarTx(tx, input)
          ),
      }),
    submitNarrative: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the report."),
        try: async () =>
          await db.$transaction(
            async (tx) => await submitNarrativeTx(tx, input)
          ),
      }),
    getProgress: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the placement."),
        try: async () => await getProgressFor(db, input),
      }),
    listNarratives: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the reports."),
        try: async () => await listNarrativesFor(db, input),
      }),
    listWarQueue: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the signed reports."),
        try: async () => await listWarQueueFor(db, input),
      }),
    listWarReports: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the weekly reports."),
        try: async () => await listWarReportsFor(db, input),
      }),
  }) satisfies RecordsWorkflowRepositoryContract;
