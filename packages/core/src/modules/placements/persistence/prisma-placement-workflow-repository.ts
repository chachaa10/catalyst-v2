import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { DocumentType } from "@core/modules/documents/documents.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type {
  ClearanceDetail,
  ClearanceEvidenceInput,
  ClearanceRow,
  FolderDraftFileRow,
  FolderDraftFiles,
  FolderDraftRow,
  JournalRow,
  NarrativeRow,
  OutsideHostInput,
  PlacementProgress,
  PlacementWorkflowRepositoryContract,
  WarQueueRow,
  WarReportRow,
  WarSubmissionRow,
} from "@core/modules/placements/application/ports/placement-workflow-repository";
import { folderDraftRoutes } from "@core/modules/placements/application/ports/placement-workflow-repository";
import type {
  ClearanceDecision,
  ClearanceEvidenceKind,
  NarrativeDecision,
  WarDecision,
} from "@core/modules/placements/domain/lcc-workflow";
import {
  acceptsClearanceSubmission,
  clearanceDecisionIsComplete,
  clearanceEvidenceKinds,
  clearanceStatuses,
  clearanceSubmissionDecisions,
  endOfWeek,
  hoursGate,
  narrativeStatuses,
  startOfWeek,
  warSubmissionStatuses,
  weekMinutes,
  weekNumberFor,
} from "@core/modules/placements/domain/lcc-workflow";
import type { PlacementOverview } from "@core/modules/placements/domain/placement-views";
import type { Actor } from "@core/shared/actor";
import {
  AppError,
  conflictError as appConflictError,
  databaseError,
  notFoundError as appNotFoundError,
  validationError as appValidationError,
} from "@core/shared/errors";
import { Effect, Predicate, Schema } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const causeDetail = (cause: unknown) => {
  if (cause instanceof Error) {
    return cause.message;
  }

  if (cause === null || cause === undefined) {
    return "";
  }

  if (Predicate.isObject(cause)) {
    return JSON.stringify(cause) ?? "";
  }

  if (Schema.is(Schema.String)(cause)) {
    return cause;
  }

  if (Predicate.isNumber(cause)) {
    return String(cause);
  }

  if (Schema.is(Schema.BigInt)(cause)) {
    return cause.toString();
  }

  if (Schema.is(Schema.Boolean)(cause)) {
    return String(cause);
  }

  return "";
};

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

  const detail = causeDetail(cause);

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | null | undefined
): value is T =>
  value !== null &&
  value !== undefined &&
  values.some((candidate) => candidate === value);

const requireOneOf = <T extends string>(
  values: readonly T[],
  value: string | null | undefined,
  label: string
) => {
  if (!isOneOf(values, value)) {
    throw failWith(databaseError(`The stored ${label} is unknown.`));
  }

  return value;
};

const clearanceDecisionOf = (value: string | null | undefined) =>
  value === null || value === undefined
    ? null
    : requireOneOf(clearanceSubmissionDecisions, value, "clearance decision");

const profileIdFor = async (client: TransactionClient, userId: string) => {
  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId },
  });

  if (!profile) {
    throw validationError("The student record is missing.");
  }

  return profile.id;
};

const queueStudentNotice = async (
  client: TransactionClient,
  input: {
    profileId: string;
    relatedId: string;
    relatedType: string;
    template: (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];
    variables: Record<string, string>;
  }
) => {
  const profile = await client.studentProfile.findUnique({
    select: { email: true, userId: true },
    where: { id: input.profileId },
  });

  if (
    profile === null ||
    profile.userId === null ||
    profile.userId.length === 0
  ) {
    return;
  }

  const { userId } = profile;

  const account =
    profile.email === null || profile.email.length === 0
      ? await client.user.findUnique({
          select: { email: true },
          where: { id: userId },
        })
      : null;

  const email = profile.email ?? account?.email ?? "";

  const event = studentNoticeEvent({
    recipient: { email, userId },
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  });

  await appendNoticeOutbox(client, { payload: event.payload });
};

const clearanceSelect = {
  adviserId: true,
  applicationId: true,
  company: { select: { id: true, name: true } },
  companyId: true,
  enrollment: {
    select: {
      id: true,
      profileId: true,
      profile: { select: { firstName: true, lastName: true } },
      sectionCourse: {
        select: {
          adviserId: true,
          section: {
            select: {
              code: true,
              program: { select: { code: true } },
              programId: true,
            },
          },
        },
      },
      sectionCourseId: true,
      termId: true,
    },
  },
  id: true,
  outsideCompanyAddress: true,
  outsideCompanyName: true,
  placement: { select: { id: true } },
  status: true,
  revisions: {
    orderBy: { revision: "desc" },
    select: {
      decidedAt: true,
      decision: true,
      id: true,
      evidence: {
        select: {
          document: { select: { fileName: true, sizeBytes: true } },
          documentId: true,
          kind: true,
        },
      },
      returnReason: true,
      revision: true,
      submittedAt: true,
    },
  },
} as const;

interface ClearanceRecord {
  adviserId: string;
  applicationId: string | null;
  company: { id: string; name: string } | null;
  companyId: string | null;
  enrollment: {
    id: string;
    profile: { firstName: string; lastName: string };
    profileId: string;
    sectionCourse: {
      adviserId: string;
      section: {
        code: string;
        program: { code: string };
        programId: string;
      };
    };
    sectionCourseId: string;
    termId: string;
  };
  id: string;
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  placement: { id: string } | null;
  status: string;
  revisions: {
    decidedAt: Date | null;
    decision: string;
    evidence: {
      document: { fileName: string; sizeBytes: number };
      documentId: string;
      kind: string;
    }[];
    id: string;
    returnReason: string | null;
    revision: number;
    submittedAt: Date;
  }[];
}

const adviserNameOf = async (client: TransactionClient, adviserId: string) => {
  const row = await client.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });

  return row?.name ?? null;
};

const toClearanceRow = (
  record: ClearanceRecord,
  adviserName: string | null
) => {
  const [latest] = record.revisions;

  return {
    adviserName,
    applicationId: record.applicationId,
    companyId: record.companyId,
    companyName:
      record.company?.name ?? record.outsideCompanyName ?? "Outside company",
    evidence: (latest?.evidence ?? []).map((row) => ({
      documentId: row.documentId,
      fileName: row.document.fileName,
      kind: requireOneOf(
        clearanceEvidenceKinds,
        row.kind,
        "clearance evidence kind"
      ),
      sizeBytes: row.document.sizeBytes,
    })),
    id: record.id,
    latestDecision: clearanceDecisionOf(latest?.decision),
    latestRevision: latest?.revision ?? null,
    placementId: record.placement?.id ?? null,
    programCode: record.enrollment.sectionCourse.section.program.code,
    returnReason: latest?.returnReason ?? null,
    revisions: record.revisions
      .map((revision) => ({
        decidedAt: revision.decidedAt?.toISOString() ?? null,
        decision: requireOneOf(
          clearanceSubmissionDecisions,
          revision.decision,
          "clearance decision"
        ),
        evidence: revision.evidence.map((row) => ({
          documentId: row.documentId,
          fileName: row.document.fileName,
          kind: requireOneOf(
            clearanceEvidenceKinds,
            row.kind,
            "clearance evidence kind"
          ),
          sizeBytes: row.document.sizeBytes,
        })),
        id: revision.id,
        returnReason: revision.returnReason,
        revision: revision.revision,
        submittedAt: revision.submittedAt.toISOString(),
      }))
      .toSorted((left, right) => left.revision - right.revision),
    status: requireOneOf(clearanceStatuses, record.status, "clearance status"),
    studentName:
      `${record.enrollment.profile.firstName} ${record.enrollment.profile.lastName}`.trim(),
    submittedAt: latest?.submittedAt.toISOString() ?? null,
  } satisfies ClearanceRow;
};

const toClearanceDetail = (
  record: ClearanceRecord,
  adviserName: string | null
) =>
  ({
    ...toClearanceRow(record, adviserName),
    outsideCompanyAddress: record.outsideCompanyAddress,
    outsideCompanyName: record.outsideCompanyName,
  }) satisfies ClearanceDetail;

const readClearance = async (
  client: TransactionClient,
  clearanceId: string
) => {
  const record = await client.placementClearance.findUnique({
    select: clearanceSelect,
    where: { id: clearanceId },
  });

  if (!record) {
    throw notFoundError("Clearance folder not found.");
  }

  return record;
};

const repeatClearanceReceipt = async (
  client: TransactionClient,
  pending: ClearanceRecord
) => {
  const [waiting] = pending.revisions;
  const decision = clearanceDecisionOf(waiting?.decision);

  if (decision === "in_review") {
    return toClearanceDetail(
      pending,
      await adviserNameOf(client, pending.adviserId)
    );
  }

  if (!acceptsClearanceSubmission(decision)) {
    throw conflictError(
      "The folder waits for the adviser check. A correction comes after a return."
    );
  }

  return null;
};

const warSelect = {
  contentSha256: true,
  decidedAt: true,
  documentId: true,
  id: true,
  recordedMinutes: true,
  report: {
    select: {
      id: true,
      placement: {
        select: {
          adviserId: true,
          id: true,
          profile: { select: { firstName: true, lastName: true } },
          profileId: true,
        },
      },
      weekNumber: true,
      weekStart: true,
    },
  },
  returnReason: true,
  revision: true,
  status: true,
  submittedAt: true,
} as const;

interface WarRecord {
  contentSha256: string;
  decidedAt: Date | null;
  documentId: string;
  id: string;
  recordedMinutes: number | null;
  report: {
    id: string;
    placement: {
      adviserId: string;
      id: string;
      profile: { firstName: string; lastName: string };
      profileId: string;
    };
    weekNumber: number;
    weekStart: Date;
  };
  returnReason: string | null;
  revision: number;
  status: string;
  submittedAt: Date;
}

const toWarRow = (record: WarRecord) =>
  ({
    contentSha256: record.contentSha256,
    decidedAt: record.decidedAt?.toISOString() ?? null,
    documentId: record.documentId,
    id: record.id,
    recordedMinutes: record.recordedMinutes,
    reportId: record.report.id,
    returnReason: record.returnReason,
    revision: record.revision,
    status: requireOneOf(warSubmissionStatuses, record.status, "WAR status"),
    studentName:
      `${record.report.placement.profile.firstName} ${record.report.placement.profile.lastName}`.trim(),
    submittedAt: record.submittedAt.toISOString(),
    weekStart: record.report.weekStart.toISOString(),
  }) satisfies WarSubmissionRow;

const narrativeSelect = {
  decidedAt: true,
  documentId: true,
  id: true,
  recordedMinutes: true,
  returnReason: true,
  revision: true,
  status: true,
  submittedAt: true,
  targetMinutes: true,
} as const;

interface NarrativeRecord {
  decidedAt: Date | null;
  documentId: string;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  status: string;
  submittedAt: Date;
  targetMinutes: number | null;
}

const toNarrativeRow = (record: NarrativeRecord) =>
  ({
    decidedAt: record.decidedAt?.toISOString() ?? null,
    documentId: record.documentId,
    id: record.id,
    recordedMinutes: record.recordedMinutes,
    returnReason: record.returnReason,
    revision: record.revision,
    status: requireOneOf(narrativeStatuses, record.status, "narrative status"),
    submittedAt: record.submittedAt.toISOString(),
    targetMinutes: record.targetMinutes,
  }) satisfies NarrativeRow;

const warTotals = async (client: TransactionClient, placementId: string) => {
  const total = await client.warSubmission.aggregate({
    _sum: { recordedMinutes: true },
    where: { placementId, status: "recorded" },
  });

  return total._sum.recordedMinutes ?? 0;
};

const targetMinutesFor = async (
  client: TransactionClient,
  placementId: string
) => {
  const placement = await client.placement.findUnique({
    select: { program: { select: { ojtTargetMinutes: true } } },
    where: { id: placementId },
  });

  return placement?.program.ojtTargetMinutes ?? null;
};

const clearanceDocumentType = {
  company_acceptance: "company_acceptance",
  memorandum_of_agreement: "moa",
  statement_of_co_responsibility: "statement_of_co_responsibility",
} as const satisfies Record<ClearanceEvidenceKind, DocumentType>;

const typeForEvidenceKind = (kind: string) => {
  if (!isOneOf(clearanceEvidenceKinds, kind)) {
    return null;
  }

  return clearanceDocumentType[kind];
};

const draftSlots = [
  {
    column: "companyAcceptanceDocumentId",
    fileKey: "companyAcceptance",
    kind: "company_acceptance",
  },
  {
    column: "memorandumDocumentId",
    fileKey: "memorandum",
    kind: "memorandum_of_agreement",
  },
  {
    column: "statementOfCoResponsibilityDocumentId",
    fileKey: "statementOfCoResponsibility",
    kind: "statement_of_co_responsibility",
  },
] as const;

const folderDraftSelect = {
  companyAcceptanceDocumentId: true,
  memorandumDocumentId: true,
  outsideCompanyAddress: true,
  outsideCompanyName: true,
  route: true,
  statementOfCoResponsibilityDocumentId: true,
  updatedAt: true,
} as const;

interface FolderDraftRecord {
  companyAcceptanceDocumentId: string | null;
  memorandumDocumentId: string | null;
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  route: string | null;
  statementOfCoResponsibilityDocumentId: string | null;
  updatedAt: Date;
}

const toFolderDraftRow = async (
  client: TransactionClient,
  record: FolderDraftRecord
) => {
  const slots = draftSlots.flatMap((slot) => {
    const documentId = record[slot.column];

    return documentId === null ? [] : [{ ...slot, documentId }];
  });

  const documents =
    slots.length === 0
      ? []
      : await client.document.findMany({
          select: { fileName: true, id: true, sizeBytes: true },
          where: { id: { in: slots.map((slot) => slot.documentId) } },
        });

  const files = slots.flatMap((slot) => {
    const document = documents.find((row) => row.id === slot.documentId);

    if (!document) {
      return [];
    }

    return [
      {
        documentId: document.id,
        fileName: document.fileName,
        kind: slot.kind,
        sizeBytes: document.sizeBytes,
      },
    ] satisfies FolderDraftFileRow[];
  });

  return {
    files,
    outsideCompanyAddress: record.outsideCompanyAddress,
    outsideCompanyName: record.outsideCompanyName,
    route:
      folderDraftRoutes.find((candidate) => candidate === record.route) ?? null,
    savedAt: record.updatedAt.toISOString(),
  };
};

const isEmptyDraft = (row: FolderDraftRow) =>
  row.route === null &&
  row.outsideCompanyName === null &&
  row.outsideCompanyAddress === null &&
  row.files.length === 0;

const requireDraftDocuments = async (
  client: TransactionClient,
  input: { files: FolderDraftFiles; profileId: string }
) => {
  const checks = draftSlots.flatMap((slot) => {
    const documentId = input.files[slot.fileKey];

    if (documentId === null) {
      return [];
    }

    return [
      client.document.findFirst({
        select: { id: true },
        where: {
          archivedAt: null,
          id: documentId,
          ownerId: input.profileId,
          ownerType: "student_profile",
          scanStatus: "ready",
          type: clearanceDocumentType[slot.kind],
        },
      }),
    ];
  });

  const found = await Promise.all(checks);

  if (found.some((row) => row === null)) {
    throw validationError(
      "Each saved file must belong to you and hold the expected type."
    );
  }
};

const requireClearanceEvidence = async (
  client: TransactionClient,
  input: {
    evidence: readonly { documentId: string; kind: string }[];
    profileId: string;
  }
) => {
  const kinds = new Set(input.evidence.map((row) => row.kind));

  for (const kind of clearanceEvidenceKinds) {
    if (!kinds.has(kind)) {
      throw validationError(`Attach the ${kind.replaceAll("_", " ")} file.`);
    }
  }

  const types = input.evidence.map((row) => {
    const type = typeForEvidenceKind(row.kind);

    if (!type) {
      throw validationError("Choose a known folder file kind.");
    }

    return type;
  });

  const found = await client.document.findMany({
    select: { id: true },
    where: {
      archivedAt: null,
      id: { in: input.evidence.map((row) => row.documentId) },
      ownerId: input.profileId,
      ownerType: "student_profile",
      scanStatus: "ready",
      type: { in: types },
    },
  });

  if (found.length !== input.evidence.length) {
    throw validationError(
      "Each folder file must belong to you, be ready, and hold the expected type."
    );
  }
};

const requireRecordFile = async (
  client: TransactionClient,
  input: {
    documentId: string;
    ownerId: string;
    ownerType: "placement";
    type: "narrative_report" | "weekly_report";
  }
) => {
  const document = await client.document.findUnique({
    select: { ownerId: true, ownerType: true, scanStatus: true, type: true },
    where: { id: input.documentId },
  });

  if (!document) {
    throw validationError("Choose the file again.");
  }

  if (
    document.ownerType !== input.ownerType ||
    document.ownerId !== input.ownerId
  ) {
    throw validationError("The file must belong to the placement.");
  }

  if (document.type !== input.type) {
    throw validationError("The file must hold the expected document type.");
  }

  if (document.scanStatus !== "ready") {
    throw conflictError("The file is not ready for review.");
  }
};

const adviserNameFor = async (client: TransactionClient, adviserId: string) => {
  const row = await client.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });

  return row?.name ?? "";
};

const sameSchoolSection = async (
  client: TransactionClient,
  input: { adviserId: string; institutionId: string }
) => {
  const scopes = await client.userRoleAssignment.findMany({
    select: { scopeId: true },
    where: {
      revokedAt: null,
      role: "ADVISER",
      scopeType: "SECTION",
      user: { deactivatedAt: null },
      userId: input.adviserId,
    },
  });

  const sectionIds = scopes.flatMap((row) =>
    row.scopeId === null || row.scopeId.length === 0 ? [] : [row.scopeId]
  );

  if (sectionIds.length === 0) {
    return null;
  }

  return await client.section.findFirst({
    select: { id: true },
    where: {
      id: { in: sectionIds },
      program: { institutionId: input.institutionId },
    },
  });
};

interface ReassignAdviserInput {
  actorId: string;
  actorRole: string;
  adviserId: string;
  placementId: string;
  reason: string;
}

interface DecideClearanceInput {
  actor: Actor;
  clearanceId: string;
  decision: ClearanceDecision;
  endsAt: string | null;
  expectedRevision: number;
  reason: string;
  startsAt: string | null;
  supervisorName: string;
}

interface DecideNarrativeInput {
  actor: Actor;
  decision: NarrativeDecision;
  reason: string;
  submissionId: string;
}

interface DecideWarInput {
  actor: Actor;
  decision: WarDecision;
  reason: string;
  recordedMinutes: number | null;
  submissionId: string;
}

interface RequestClearanceInput {
  actorId: string;
  applicationId: string | null;
  evidence: readonly ClearanceEvidenceInput[];
  outsideHost: OutsideHostInput | null;
}

interface SubmitSignedWarInput {
  actorId: string;
  contentSha256: string;
  documentId: string;
  weekStart: string;
}

interface DecisionStamp {
  decidedAt: Date;
  decidedById: string;
}

interface ClearanceSubmissionData {
  clearanceId: string;
  evidence?: {
    create: { documentId: string; kind: ClearanceEvidenceInput["kind"] }[];
  };
  revision: number;
  submittedById: string;
}

interface NarrativeDecisionRecord {
  id: string;
  placement: {
    adviserId: string;
    companyName: string;
    profile: { firstName: string; lastName: string };
    profileId: string;
    status: string;
    studentName: string;
  };
  placementId: string;
  revision: number;
}

const optionalText = (value: string | null) =>
  value === null || value.length === 0 ? null : value;

const optionalDate = (value: string | null) =>
  value === null || value.length === 0 ? null : new Date(value);

const narrativeScopeFor = (actor: Actor) => {
  if (actor.role === "adviser") {
    return {
      placement: { adviserId: actor.userId },
      status: "in_review" as const,
    };
  }

  if (actor.role === "student") {
    return {
      placement: { profile: { userId: actor.userId } },
      status: { in: [...narrativeStatuses] },
    };
  }

  return {};
};

const warScopeFor = (actor: Actor) => {
  if (actor.role === "adviser") {
    return { placement: { adviserId: actor.userId } };
  }

  if (actor.role === "student") {
    return { placement: { profile: { userId: actor.userId } } };
  }

  return {};
};

const reassignAdviserTx = async (
  tx: TransactionClient,
  input: ReassignAdviserInput
) => {
  const placement = await tx.placement.findUnique({
    select: {
      adviserId: true,
      companyName: true,
      id: true,
      program: {
        select: { code: true, id: true, institutionId: true },
      },
      sectionCourse: { select: { sectionId: true } },
      sectionCourseCode: true,
      sectionCourseId: true,
      startsAt: true,
      status: true,
      studentName: true,
    },
    where: { id: input.placementId },
  });

  if (!placement) {
    throw notFoundError("Placement not found.");
  }

  if (placement.status !== "active") {
    throw conflictError("Only an active placement moves.");
  }

  if (placement.adviserId === input.adviserId) {
    throw conflictError("The placement already holds this adviser.");
  }

  const assignment = await tx.userRoleAssignment.findFirst({
    select: { id: true },
    where: {
      revokedAt: null,
      role: "ADVISER",
      user: { deactivatedAt: null },
      userId: input.adviserId,
      OR: [
        {
          scopeId: placement.program.institutionId,
          scopeType: "INSTITUTION",
        },
        {
          scopeId: placement.program.id,
          scopeType: "PROGRAM",
        },
        {
          scopeId: placement.sectionCourse.sectionId,
          scopeType: "SECTION",
        },
      ],
    },
  });

  const sameSection = assignment
    ? null
    : await sameSchoolSection(tx, {
        adviserId: input.adviserId,
        institutionId: placement.program.institutionId,
      });

  if (!(assignment ?? sameSection)) {
    throw validationError("Choose an adviser of this school.");
  }

  await tx.placement.update({
    data: { adviserId: input.adviserId },
    where: { id: placement.id },
  });
  await appendAuditRow(tx, {
    action: "placement.reassign",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      fromAdviserId: placement.adviserId,
      toAdviserId: input.adviserId,
    },
    outcome: "done",
    reason: input.reason,
    targetId: placement.id,
    targetType: "placement",
  });

  const recorded = await tx.warSubmission.findMany({
    select: { recordedMinutes: true },
    where: { placementId: placement.id, status: "recorded" },
  });

  return {
    adviserId: input.adviserId,
    adviserName: await adviserNameFor(tx, input.adviserId),
    companyName: placement.companyName,
    hours: {
      recordedMinutes: recorded.reduce(
        (total, row) => total + (row.recordedMinutes ?? 0),
        0
      ),
      targetMinutes: await targetMinutesFor(tx, placement.id),
    },
    id: placement.id,
    programCode: placement.program.code,
    sectionCourseCode: placement.sectionCourseCode,
    startedAt: placement.startsAt.toISOString(),
    status: placement.status,
    studentName: placement.studentName,
  } satisfies PlacementOverview;
};

const reassignAdviser = async (db: Database, input: ReassignAdviserInput) =>
  await db.$transaction(async (tx) => await reassignAdviserTx(tx, input));

const latestForDecision = (
  clearance: ClearanceRecord,
  input: DecideClearanceInput
) => {
  if (clearance.adviserId !== input.actor.userId) {
    throw notFoundError("Clearance folder not found.");
  }

  if (clearance.status !== "pending") {
    throw conflictError("The folder already holds a decision.");
  }

  const [latest] = clearance.revisions;

  if (!latest || latest.decision !== "in_review") {
    throw conflictError("The folder holds no copy that waits for a check.");
  }

  if (input.expectedRevision !== latest.revision) {
    throw conflictError(
      `A newer copy arrived. Revision ${latest.revision} waits for a check.`
    );
  }

  return latest;
};

const returnClearanceDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    clearance: ClearanceRecord;
    decided: DecisionStamp;
    latest: { id: string; revision: number };
    reason: string;
  }
) => {
  await tx.clearanceSubmission.update({
    data: {
      ...input.decided,
      decision: "returned",
      returnReason: input.reason,
    },
    where: { id: input.latest.id },
  });
  await appendAuditRow(tx, {
    action: "clearance.return",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { revision: input.latest.revision },
    outcome: "done",
    reason: input.reason,
    targetId: input.clearance.id,
    targetType: "clearance_submission",
  });
  await queueStudentNotice(tx, {
    profileId: input.clearance.enrollment.profileId,
    relatedId: input.clearance.id,
    relatedType: "clearance_submission",
    template: studentNoticeTemplates.clearanceReturned,
    variables: { reason: input.reason, status: "returned" },
  });

  return toClearanceDetail(
    await readClearance(tx, input.clearance.id),
    await adviserNameOf(tx, input.clearance.adviserId)
  );
};

const clearClearanceDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    clearance: ClearanceRecord;
    decided: DecisionStamp;
    endsAt: Date;
    latest: { id: string; revision: number };
    startsAt: Date;
    supervisorName: string;
  }
) => {
  const { clearance } = input;

  await tx.clearanceSubmission.update({
    data: { ...input.decided, decision: "cleared" },
    where: { id: input.latest.id },
  });
  await tx.placementClearance.update({
    data: { status: "cleared" },
    where: { id: clearance.id },
  });

  const studentName =
    `${clearance.enrollment.profile.firstName} ${clearance.enrollment.profile.lastName}`.trim();

  await tx.placement.create({
    data: {
      adviserId: clearance.adviserId,
      clearanceId: clearance.id,
      companyId: clearance.companyId,
      companyName:
        clearance.company?.name ??
        clearance.outsideCompanyName ??
        "Outside company",
      courseHours: null,
      endsAt: input.endsAt,
      profileId: clearance.enrollment.profileId,
      programId: clearance.enrollment.sectionCourse.section.programId,
      sectionCourseCode: clearance.enrollment.sectionCourse.section.code,
      sectionCourseId: clearance.enrollment.sectionCourseId,
      startsAt: input.startsAt,
      status: "active",
      studentName,
      supervisorName: input.supervisorName,
      termId: clearance.enrollment.termId,
    },
    select: { id: true },
  });
  await appendAuditRow(tx, {
    action: "clearance.clear",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      applicationId: clearance.applicationId,
      outsideCompany: clearance.companyId === null,
      revision: input.latest.revision,
    },
    outcome: "done",
    targetId: clearance.id,
    targetType: "clearance_submission",
  });
  await queueStudentNotice(tx, {
    profileId: clearance.enrollment.profileId,
    relatedId: clearance.id,
    relatedType: "clearance_submission",
    template: studentNoticeTemplates.clearanceCleared,
    variables: { status: "cleared" },
  });

  return toClearanceDetail(
    await readClearance(tx, clearance.id),
    await adviserNameOf(tx, clearance.adviserId)
  );
};

const decideClearanceTx = async (
  tx: TransactionClient,
  input: DecideClearanceInput
) => {
  const clearance = await readClearance(tx, input.clearanceId);
  const latest = latestForDecision(clearance, input);
  const startsAt = optionalDate(input.startsAt);
  const endsAt = optionalDate(input.endsAt);

  const problem = clearanceDecisionIsComplete({
    decision: input.decision,
    endsAt,
    reason: input.reason,
    startsAt,
    supervisorName: input.supervisorName,
  });

  if (problem !== null) {
    throw validationError(problem);
  }

  const decided = {
    decidedAt: new Date(),
    decidedById: input.actor.userId,
  };

  if (input.decision === "return") {
    return await returnClearanceDecision(tx, {
      actor: input.actor,
      clearance,
      decided,
      latest,
      reason: input.reason,
    });
  }

  if (startsAt === null || endsAt === null) {
    throw validationError(
      "Enter the start and end dates from the acceptance form."
    );
  }

  return await clearClearanceDecision(tx, {
    actor: input.actor,
    clearance,
    decided,
    endsAt,
    latest,
    startsAt,
    supervisorName: input.supervisorName,
  });
};

const decideClearance = async (db: Database, input: DecideClearanceInput) =>
  await db.$transaction(async (tx) => await decideClearanceTx(tx, input));

const returnNarrativeDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    decided: DecisionStamp;
    reason: string;
    submission: NarrativeDecisionRecord;
  }
) => {
  await tx.narrativeSubmission.update({
    data: {
      ...input.decided,
      returnReason: input.reason,
      status: "returned",
    },
    where: { id: input.submission.id },
  });
  await appendAuditRow(tx, {
    action: "narrative.return",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { revision: input.submission.revision },
    outcome: "done",
    reason: input.reason,
    targetId: input.submission.id,
    targetType: "narrative_report",
  });
  await queueStudentNotice(tx, {
    profileId: input.submission.placement.profileId,
    relatedId: input.submission.id,
    relatedType: "narrative_report",
    template: studentNoticeTemplates.narrativeReturned,
    variables: { reason: input.reason, status: "returned" },
  });

  return toNarrativeRow(
    await tx.narrativeSubmission.findUniqueOrThrow({
      select: narrativeSelect,
      where: { id: input.submission.id },
    })
  );
};

const acceptNarrativeDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    decided: DecisionStamp;
    submission: NarrativeDecisionRecord;
  }
) => {
  const { submission } = input;
  const recordedMinutes = await warTotals(tx, submission.placementId);
  const targetMinutes = await targetMinutesFor(tx, submission.placementId);
  const gate = hoursGate({ recordedMinutes, targetMinutes });

  if (!gate.open) {
    throw conflictError(gate.reason ?? "The report cannot be accepted.");
  }

  if (submission.placement.status !== "active") {
    throw conflictError("The placement is not active.");
  }

  await tx.narrativeSubmission.update({
    data: {
      ...input.decided,
      recordedMinutes,
      status: "accepted",
      targetMinutes,
    },
    where: { id: submission.id },
  });
  await tx.placement.update({
    data: { status: "completed" },
    where: { id: submission.placementId },
  });
  await tx.completion.upsert({
    create: {
      adviserConfirmedAt: new Date(),
      adviserConfirmedById: input.actor.userId,
      placementId: submission.placementId,
      snapshot: { recordedMinutes, targetMinutes },
      status: "completed",
      studentName: submission.placement.studentName,
    },
    update: {
      adviserConfirmedAt: new Date(),
      adviserConfirmedById: input.actor.userId,
      snapshot: { recordedMinutes, targetMinutes },
      status: "completed",
    },
    where: { placementId: submission.placementId },
  });
  await appendAuditRow(tx, {
    action: "narrative.accept",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      recordedMinutes,
      revision: submission.revision,
      targetMinutes,
    },
    outcome: "done",
    targetId: submission.id,
    targetType: "narrative_report",
  });

  await queueStudentNotice(tx, {
    profileId: submission.placement.profileId,
    relatedId: submission.id,
    relatedType: "narrative_report",
    template: studentNoticeTemplates.narrativeAccepted,
    variables: { status: "accepted" },
  });

  return toNarrativeRow(
    await tx.narrativeSubmission.findUniqueOrThrow({
      select: narrativeSelect,
      where: { id: submission.id },
    })
  );
};

const decideNarrativeTx = async (
  tx: TransactionClient,
  input: DecideNarrativeInput
) => {
  const submission = await tx.narrativeSubmission.findUnique({
    select: {
      id: true,
      placementId: true,
      revision: true,
      status: true,
      placement: {
        select: {
          adviserId: true,
          companyName: true,
          profile: { select: { firstName: true, lastName: true } },
          profileId: true,
          status: true,
          studentName: true,
        },
      },
    },
    where: { id: input.submissionId },
  });

  if (!submission || submission.placement.adviserId !== input.actor.userId) {
    throw notFoundError("Report not found.");
  }

  if (submission.status !== "in_review") {
    throw conflictError("The report holds a decision.");
  }

  const decided = {
    decidedAt: new Date(),
    decidedById: input.actor.userId,
  };

  if (input.decision === "return") {
    return await returnNarrativeDecision(tx, {
      actor: input.actor,
      decided,
      reason: input.reason,
      submission,
    });
  }

  return await acceptNarrativeDecision(tx, {
    actor: input.actor,
    decided,
    submission,
  });
};

const decideNarrative = async (db: Database, input: DecideNarrativeInput) =>
  await db.$transaction(async (tx) => await decideNarrativeTx(tx, input));

const returnWarDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    decided: DecisionStamp;
    reason: string;
    submission: WarRecord;
  }
) => {
  await tx.warSubmission.update({
    data: {
      ...input.decided,
      recordedMinutes: null,
      returnReason: input.reason,
      status: "returned",
    },
    where: { id: input.submission.id },
  });
  await appendAuditRow(tx, {
    action: "weekly_report.return",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      revision: input.submission.revision,
      wasRecorded: input.submission.status,
    },
    outcome: "done",
    reason: input.reason,
    targetId: input.submission.id,
    targetType: "war_submission",
  });
  await queueStudentNotice(tx, {
    profileId: input.submission.report.placement.profileId,
    relatedId: input.submission.id,
    relatedType: "war_submission",
    template: studentNoticeTemplates.warReturned,
    variables: {
      reason: input.reason,
      status: "returned",
      week: String(input.submission.report.weekNumber),
    },
  });
};

const recordWarDecision = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    decided: DecisionStamp;
    recordedMinutes: number | null;
    submission: WarRecord;
  }
) => {
  if (input.submission.status === "recorded") {
    throw conflictError("The report already counts.");
  }

  if (input.submission.status !== "in_review") {
    throw conflictError("The report is not under review.");
  }

  await tx.warSubmission.update({
    data: {
      ...input.decided,
      recordedMinutes: input.recordedMinutes,
      status: "recorded",
    },
    where: { id: input.submission.id },
  });
  await appendAuditRow(tx, {
    action: "weekly_report.record",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      recordedMinutes: input.recordedMinutes,
      revision: input.submission.revision,
    },
    outcome: "done",
    targetId: input.submission.id,
    targetType: "war_submission",
  });
  await queueStudentNotice(tx, {
    profileId: input.submission.report.placement.profileId,
    relatedId: input.submission.id,
    relatedType: "war_submission",
    template: studentNoticeTemplates.warRecorded,
    variables: {
      minutes: String(input.recordedMinutes ?? 0),
      status: "recorded",
      week: String(input.submission.report.weekNumber),
    },
  });
};

const decideWarTx = async (tx: TransactionClient, input: DecideWarInput) => {
  const submission = await tx.warSubmission.findUnique({
    select: warSelect,
    where: { id: input.submissionId },
  });

  if (
    !submission ||
    submission.report.placement.adviserId !== input.actor.userId
  ) {
    throw notFoundError("Signed report not found.");
  }

  const decided = {
    decidedAt: new Date(),
    decidedById: input.actor.userId,
  };

  await (input.decision === "return"
    ? returnWarDecision(tx, {
        actor: input.actor,
        decided,
        reason: input.reason,
        submission,
      })
    : recordWarDecision(tx, {
        actor: input.actor,
        decided,
        recordedMinutes: input.recordedMinutes,
        submission,
      }));

  return toWarRow(
    await tx.warSubmission.findUniqueOrThrow({
      select: warSelect,
      where: { id: submission.id },
    })
  );
};

const decideWar = async (db: Database, input: DecideWarInput) =>
  await db.$transaction(async (tx) => await decideWarTx(tx, input));

const createClearanceSubmission = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    evidence: readonly ClearanceEvidenceInput[];
    revision: number;
    targetId: string;
  }
) => {
  const data: ClearanceSubmissionData = {
    clearanceId: input.targetId,
    revision: input.revision,
    submittedById: input.actorId,
  };

  if (input.evidence.length > 0) {
    data.evidence = {
      create: input.evidence.map((row) => ({
        documentId: row.documentId,
        kind: row.kind,
      })),
    };
  }

  await tx.clearanceSubmission.create({ data });
};

const requestClearanceTx = async (
  tx: TransactionClient,
  input: RequestClearanceInput
) => {
  const profileId = await profileIdFor(tx, input.actorId);
  const applicationId = optionalText(input.applicationId);

  const enrollment =
    applicationId === null
      ? await latestEnrollment(tx, profileId)
      : await enrollmentForApplication(tx, { applicationId, profileId });

  const pending = await tx.placementClearance.findFirst({
    orderBy: { createdAt: "desc" },
    select: clearanceSelect,
    where: { enrollmentId: enrollment.id, status: "pending" },
  });

  const receipt = pending ? await repeatClearanceReceipt(tx, pending) : null;

  if (receipt) {
    return receipt;
  }

  await requireClearanceEvidence(tx, {
    evidence: input.evidence,
    profileId,
  });

  const created = pending
    ? null
    : await tx.placementClearance.create({
        data: {
          adviserId: enrollment.adviserId,
          applicationId,
          companyId: applicationId === null ? null : enrollment.companyId,
          enrollmentId: enrollment.id,
          outsideCompanyAddress: input.outsideHost?.address ?? null,
          outsideCompanyName: input.outsideHost?.name ?? null,
        },
        select: { id: true },
      });

  const target = pending ?? (await readClearance(tx, created?.id ?? ""));
  const revision = (target.revisions[0]?.revision ?? 0) + 1;

  await createClearanceSubmission(tx, {
    actorId: input.actorId,
    evidence: input.evidence,
    revision,
    targetId: target.id,
  });
  await appendAuditRow(tx, {
    action: "clearance.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      applicationId,
      evidenceCount: input.evidence.length,
      outsideCompany: input.outsideHost?.name ?? null,
      revision,
    },
    outcome: "done",
    targetId: target.id,
    targetType: "clearance_submission",
  });

  return toClearanceDetail(
    await readClearance(tx, target.id),
    await adviserNameOf(tx, target.adviserId)
  );
};

const requestClearance = async (db: Database, input: RequestClearanceInput) =>
  await db.$transaction(async (tx) => await requestClearanceTx(tx, input));

const duplicateWarReceipt = (
  duplicate: WarRecord | null,
  weekStart: string
) => {
  if (!duplicate) {
    return null;
  }

  const sameWeek =
    startOfWeek(duplicate.report.weekStart).getTime() ===
    startOfWeek(new Date(weekStart)).getTime();

  if (sameWeek) {
    return toWarRow(duplicate);
  }

  throw conflictError(
    "This signed report is already on file for another week. It counts once."
  );
};

const requireWarWeekFree = async (
  tx: TransactionClient,
  input: { placementId: string; weekEnd: Date; weekStart: Date }
) => {
  const overlap = await tx.weeklyAccomplishmentReport.findFirst({
    select: { id: true, weekStart: true },
    where: {
      placementId: input.placementId,
      weekEnd: { gte: input.weekStart },
      weekStart: { lte: input.weekEnd },
    },
  });

  if (overlap && overlap.weekStart.getTime() !== input.weekStart.getTime()) {
    throw conflictError("The week overlaps another report.");
  }
};

const requireOpenWarSubmission = async (
  tx: TransactionClient,
  reportId: string
) => {
  const current = await tx.warSubmission.findFirst({
    orderBy: { revision: "desc" },
    select: { revision: true, status: true },
    where: { reportId },
  });

  if (current?.status === "in_review" || current?.status === "recorded") {
    throw conflictError(
      current.status === "recorded"
        ? "The report already counts. The adviser returns it before a new signed copy."
        : "The adviser holds the signed copy."
    );
  }

  return current;
};

const submitSignedWarTx = async (
  tx: TransactionClient,
  input: SubmitSignedWarInput
) => {
  const placementId = await activePlacementId(tx, input.actorId);

  const placement = await tx.placement.findUniqueOrThrow({
    select: { startsAt: true },
    where: { id: placementId },
  });

  const duplicate = await tx.warSubmission.findUnique({
    select: warSelect,
    where: {
      placementId_contentSha256: {
        contentSha256: input.contentSha256,
        placementId,
      },
    },
  });

  const duplicateReceipt = duplicateWarReceipt(duplicate, input.weekStart);

  if (duplicateReceipt) {
    return duplicateReceipt;
  }

  await requireRecordFile(tx, {
    documentId: input.documentId,
    ownerId: placementId,
    ownerType: "placement",
    type: "weekly_report",
  });

  const weekStart = new Date(input.weekStart);
  const weekEnd = endOfWeek(weekStart);

  await requireWarWeekFree(tx, { placementId, weekEnd, weekStart });

  const report = await tx.weeklyAccomplishmentReport.upsert({
    create: {
      placementId,
      weekEnd,
      weekNumber: weekNumberFor(placement.startsAt, weekStart),
      weekStart,
    },
    select: { id: true },
    update: {},
    where: { placementId_weekStart: { placementId, weekStart } },
  });

  const current = await requireOpenWarSubmission(tx, report.id);

  const created = await tx.warSubmission.create({
    data: {
      contentSha256: input.contentSha256,
      documentId: input.documentId,
      placementId,
      reportId: report.id,
      revision: (current?.revision ?? 0) + 1,
      submittedById: input.actorId,
    },
    select: warSelect,
  });

  await appendAuditRow(tx, {
    action: "weekly_report.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      contentSha256: input.contentSha256,
      revision: created.revision,
      weekStart: weekStart.toISOString(),
    },
    outcome: "done",
    targetId: created.id,
    targetType: "war_submission",
  });

  return toWarRow(created);
};

const submitSignedWar = async (db: Database, input: SubmitSignedWarInput) =>
  await db.$transaction(async (tx) => await submitSignedWarTx(tx, input));

export const createPrismaPlacementWorkflowRepository = (db: Database) =>
  ({
    reassignAdviser: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not reassign the adviser."),
        try: async () => await reassignAdviser(db, input),
      }),

    decideClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the folder check."),
        try: async () => await decideClearance(db, input),
      }),

    decideNarrative: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not save the report decision."),
        try: async () => await decideNarrative(db, input),
      }),

    decideWar: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not save the report decision."),
        try: async () => await decideWar(db, input),
      }),

    deleteJournalEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not delete the note."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actorId);

            const entry = await tx.journalEntry.findFirst({
              select: { id: true, placementId: true },
              where: {
                id: input.entryId,
                placement: { profileId },
              },
            });

            if (!entry) {
              throw notFoundError("Note not found.");
            }

            await tx.journalEntry.delete({ where: { id: entry.id } });
            await appendAuditRow(tx, {
              action: "journal.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: entry.id,
              targetType: "journal_entry",
            });

            return { id: entry.id };
          }),
      }),

    deleteWarDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not delete the draft."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const placementId = await activePlacementId(tx, input.actorId);

            const report = await tx.weeklyAccomplishmentReport.findFirst({
              select: {
                id: true,
                submissions: { select: { id: true }, take: 1 },
              },
              where: { placementId, weekStart: new Date(input.weekStart) },
            });

            if (!report) {
              throw notFoundError("Draft not found.");
            }

            if (report.submissions.length > 0) {
              throw conflictError(
                "A signed copy is on file. The draft stays in the history."
              );
            }

            await tx.warDraft.deleteMany({ where: { reportId: report.id } });
            await tx.weeklyAccomplishmentReport.delete({
              where: { id: report.id },
            });
            await appendAuditRow(tx, {
              action: "weekly_report.draft.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: report.id,
              targetType: "weekly_report",
            });

            return { placementId };
          }),
      }),

    getProgress: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the placement."),
        try: async () => {
          const placement = await db.placement.findUnique({
            select: {
              adviserId: true,
              completion: { select: { status: true } },
              id: true,
              profile: {
                select: {
                  firstName: true,
                  id: true,
                  lastName: true,
                  userId: true,
                },
              },
              program: { select: { ojtTargetMinutes: true } },
              status: true,
            },
            where: { id: input.placementId },
          });

          if (!placement) {
            return null;
          }

          const scoped =
            input.actor.role === "admin" ||
            placement.adviserId === input.actor.userId ||
            placement.profile.userId === input.actor.userId;

          if (!scoped) {
            return null;
          }

          const recordedMinutes = await warTotals(db, placement.id);

          const drafts = await db.warDraftDay.findMany({
            select: { netMinutes: true },
            where: { draft: { report: { placementId: placement.id } } },
          });

          const progress: PlacementProgress = {
            completionStatus: placement.completion?.status ?? null,
            hours: {
              recordedMinutes,
              targetMinutes: placement.program.ojtTargetMinutes,
            },
            placementId: placement.id,
            studentName:
              `${placement.profile.firstName} ${placement.profile.lastName}`.trim(),
            weeklyMinutes: weekMinutes(drafts),
          };

          return progress;
        },
      }),

    deleteFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not remove the draft."),
        try: async () => {
          const profileId = await profileIdFor(db, input.actorId);

          const removed = await db.folderDraft.deleteMany({
            where: { profileId },
          });

          return { removed: removed.count > 0 };
        },
      }),

    readFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the draft."),
        try: async () => {
          const profileId = await profileIdFor(db, input.actorId);

          const record = await db.folderDraft.findUnique({
            select: folderDraftSelect,
            where: { profileId },
          });

          if (!record) {
            return null;
          }

          const row = await toFolderDraftRow(db, record);

          return isEmptyDraft(row) ? null : row;
        },
      }),

    saveFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the draft."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actorId);
            await requireDraftDocuments(tx, {
              files: input.files,
              profileId,
            });

            const fields = {
              companyAcceptanceDocumentId: input.files.companyAcceptance,
              memorandumDocumentId: input.files.memorandum,
              outsideCompanyAddress: input.outsideCompanyAddress,
              outsideCompanyName: input.outsideCompanyName,
              route: input.route,
              statementOfCoResponsibilityDocumentId:
                input.files.statementOfCoResponsibility,
            };

            const saved = await tx.folderDraft.upsert({
              create: { ...fields, profileId },
              select: folderDraftSelect,
              update: fields,
              where: { profileId },
            });

            return await toFolderDraftRow(tx, saved);
          }),
      }),

    listClearances: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the folders."),
        try: async () => {
          const where =
            input.actor.role === "adviser"
              ? { adviserId: input.actor.userId }
              : { enrollment: { profile: { userId: input.actor.userId } } };

          const scoped =
            input.actor.role === "adviser" || input.actor.role === "student"
              ? where
              : {};

          const filtered = input.status
            ? { ...scoped, status: input.status }
            : scoped;

          const records = await db.placementClearance.findMany({
            orderBy: { createdAt: "desc" },
            select: clearanceSelect,
            where: filtered,
          });

          const names = new Map(
            await Promise.all(
              [...new Set(records.map((row) => row.adviserId))].map(
                async (id) => [id, await adviserNameOf(db, id)] as const
              )
            )
          );

          return records.map((row) =>
            toClearanceRow(row, names.get(row.adviserId) ?? null)
          );
        },
      }),

    listJournal: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the notes."),
        try: async () => {
          const profileId = await profileIdFor(db, input.actorId);

          const entries = await db.journalEntry.findMany({
            orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
            select: { body: true, entryDate: true, id: true, updatedAt: true },
            where: { placement: { profileId } },
          });

          return entries.map(
            (entry) =>
              ({
                body: entry.body,
                entryDate: entry.entryDate.toISOString(),
                id: entry.id,
                updatedAt: entry.updatedAt.toISOString(),
              }) satisfies JournalRow
          );
        },
      }),

    listNarratives: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the reports."),
        try: async () => {
          const where = narrativeScopeFor(input.actor);

          const records = await db.narrativeSubmission.findMany({
            orderBy: { submittedAt: "asc" },
            select: narrativeSelect,
            where,
          });

          return records.map(toNarrativeRow);
        },
      }),

    listWarQueue: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the signed reports."),
        try: async () => {
          const scope = warScopeFor(input.actor);

          const records = await db.warSubmission.findMany({
            orderBy: { submittedAt: "asc" },
            select: warSelect,
            where: { ...scope, status: "in_review" },
          });

          return records.map(
            (record) =>
              ({
                ...toWarRow(record),
                placementId: record.report.placement.id,
              }) satisfies WarQueueRow
          );
        },
      }),

    listWarReports: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the weekly reports."),
        try: async () => {
          const placementId = await activePlacementId(db, input.actorId);

          const records = await db.weeklyAccomplishmentReport.findMany({
            orderBy: { weekStart: "asc" },
            select: {
              draft: {
                select: {
                  days: {
                    orderBy: { workDate: "asc" },
                    select: {
                      accomplishments: true,
                      id: true,
                      netMinutes: true,
                      workDate: true,
                      timeRanges: {
                        select: { endMinute: true, startMinute: true },
                      },
                    },
                  },
                  updatedAt: true,
                },
              },
              weekEnd: true,
              weekNumber: true,
              weekStart: true,
            },
            where: { placementId },
          });

          return records.map(
            (record) =>
              ({
                days: (record.draft?.days ?? []).map((day) => ({
                  accomplishments: day.accomplishments,
                  id: day.id,
                  netMinutes: day.netMinutes,
                  ranges: day.timeRanges,
                  workDate: day.workDate.toISOString(),
                })),
                draftUpdatedAt: record.draft?.updatedAt.toISOString() ?? null,
                weekEnd: record.weekEnd.toISOString(),
                weekNumber: record.weekNumber,
                weekStart: record.weekStart.toISOString(),
                weeklyMinutes: weekMinutes(record.draft?.days ?? []),
              }) satisfies WarReportRow
          );
        },
      }),

    requestClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the folder."),
        try: async () => await requestClearance(db, input),
      }),

    saveJournalEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the note."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actorId);
            const placementId = await activePlacementId(tx, input.actorId);

            const entryId =
              input.entryId === null || input.entryId.length === 0
                ? null
                : input.entryId;

            if (entryId !== null) {
              const owned = await tx.journalEntry.findFirst({
                select: { id: true },
                where: { id: entryId, placement: { profileId } },
              });

              if (!owned) {
                throw notFoundError("Note not found.");
              }

              const updated = await tx.journalEntry.update({
                data: {
                  body: input.body,
                  entryDate: new Date(input.entryDate),
                },
                select: {
                  body: true,
                  entryDate: true,
                  id: true,
                  updatedAt: true,
                },
                where: { id: owned.id },
              });

              return {
                body: updated.body,
                entryDate: updated.entryDate.toISOString(),
                id: updated.id,
                updatedAt: updated.updatedAt.toISOString(),
              };
            }

            const created = await tx.journalEntry.create({
              data: {
                body: input.body,
                entryDate: new Date(input.entryDate),
                placementId,
              },
              select: {
                body: true,
                entryDate: true,
                id: true,
                updatedAt: true,
              },
            });

            return {
              body: created.body,
              entryDate: created.entryDate.toISOString(),
              id: created.id,
              updatedAt: created.updatedAt.toISOString(),
            };
          }),
      }),

    saveWarDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the draft."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const placementId = await activePlacementId(tx, input.actorId);

            const placement = await tx.placement.findUniqueOrThrow({
              select: { startsAt: true },
              where: { id: placementId },
            });

            const weekStart = new Date(input.weekStart);
            const weekEnd = endOfWeek(weekStart);

            const nearby = await tx.weeklyAccomplishmentReport.findMany({
              select: { weekStart: true },
              where: {
                placementId,
                weekEnd: { gte: weekStart },
                weekStart: { lte: weekEnd },
              },
            });

            if (
              nearby.some(
                (row) => row.weekStart.getTime() !== weekStart.getTime()
              )
            ) {
              throw conflictError("The week overlaps another report.");
            }

            const report = await tx.weeklyAccomplishmentReport.upsert({
              create: {
                placementId,
                weekEnd,
                weekNumber: weekNumberFor(placement.startsAt, weekStart),
                weekStart,
              },
              select: {
                id: true,
                submissions: { select: { id: true, status: true } },
              },
              update: {},
              where: { placementId_weekStart: { placementId, weekStart } },
            });

            if (report.submissions.some((row) => row.status === "in_review")) {
              throw conflictError("The adviser holds the signed copy.");
            }

            await tx.warDraft.upsert({
              create: {
                department: input.department,
                reportId: report.id,
                supervisorContact: input.supervisorContact,
                supervisorName: input.supervisorName,
              },
              update: {
                department: input.department,
                supervisorContact: input.supervisorContact,
                supervisorName: input.supervisorName,
              },
              where: { reportId: report.id },
            });
            await tx.warDraftDay.deleteMany({ where: { draftId: report.id } });
            const createdDays: { id: string; workDate: Date }[] = [];

            const dayRows = input.days.map((day) => ({
              accomplishments: day.accomplishments.trim(),
              draftId: report.id,
              netMinutes: day.netMinutes,
              workDate: new Date(day.workDate),
            }));

            const createdRows = await Promise.all(
              dayRows.map(
                async (data) =>
                  await tx.warDraftDay.create({
                    data,
                    select: { id: true, workDate: true },
                  })
              )
            );

            const rangeRows = createdRows.flatMap((row, index) =>
              (input.days[index]?.ranges ?? []).map((range) => ({
                dayId: row.id,
                endMinute: range.endMinute,
                startMinute: range.startMinute,
              }))
            );

            if (rangeRows.length > 0) {
              await tx.warDraftTimeRange.createMany({ data: rangeRows });
            }

            createdDays.push(...createdRows);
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
              targetId: report.id,
              targetType: "weekly_report",
            });

            return {
              days: input.days.map((day, index) => ({
                ...day,
                id: createdDays[index]?.id ?? day.workDate,
              })),
              draftUpdatedAt: new Date().toISOString(),
              weekEnd: weekEnd.toISOString(),
              weekNumber: weekNumberFor(placement.startsAt, weekStart),
              weekStart: weekStart.toISOString(),
              weeklyMinutes: weekMinutes(input.days),
            };
          }),
      }),

    submitNarrative: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the report."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const placementId = await activePlacementId(tx, input.actorId);

            if (placementId !== input.placementId) {
              throw notFoundError("Placement not found.");
            }

            const recordedMinutes = await warTotals(tx, placementId);
            const targetMinutes = await targetMinutesFor(tx, placementId);
            const gate = hoursGate({ recordedMinutes, targetMinutes });

            if (!gate.open) {
              throw conflictError(
                gate.reason ?? "The report cannot be submitted."
              );
            }

            await requireRecordFile(tx, {
              documentId: input.documentId,
              ownerId: placementId,
              ownerType: "placement",
              type: "narrative_report",
            });

            const open = await tx.narrativeSubmission.findFirst({
              select: { id: true },
              where: {
                placementId,
                status: { in: ["in_review", "accepted"] },
              },
            });

            if (open) {
              throw conflictError(
                "A report on file waits for the adviser or holds an acceptance."
              );
            }

            const last = await tx.narrativeSubmission.findFirst({
              orderBy: { revision: "desc" },
              select: { revision: true },
              where: { placementId },
            });

            const created = await tx.narrativeSubmission.create({
              data: {
                documentId: input.documentId,
                placementId,
                revision: (last?.revision ?? 0) + 1,
                status: "in_review",
                submittedById: input.actorId,
              },
              select: narrativeSelect,
            });

            await appendAuditRow(tx, {
              action: "narrative.submit",
              actorId: input.actorId,
              actorRole: "student",
              metadata: {
                recordedMinutes,
                revision: created.revision,
                targetMinutes,
              },
              outcome: "done",
              targetId: created.id,
              targetType: "narrative_report",
            });

            return toNarrativeRow(created);
          }),
      }),

    submitSignedWar: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not submit the signed report."),
        try: async () => await submitSignedWar(db, input),
      }),
  }) satisfies PlacementWorkflowRepositoryContract;

const enrollmentForApplication = async (
  client: TransactionClient,
  input: { applicationId: string; profileId: string }
) => {
  const application = await client.application.findUnique({
    select: {
      id: true,
      profileId: true,
      status: true,
      posting: { select: { companyId: true, termId: true } },
    },
    where: { id: input.applicationId },
  });

  if (!application || application.profileId !== input.profileId) {
    throw notFoundError("Application not found.");
  }

  if (application.status !== "accepted") {
    throw conflictError("The offer is not accepted yet.");
  }

  const placement = await client.placement.findFirst({
    select: { id: true },
    where: { profileId: input.profileId, status: "active" },
  });

  if (placement) {
    throw conflictError("The student already holds an active placement.");
  }

  const enrollment = await client.courseEnrollment.findFirst({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      sectionCourse: { select: { adviserId: true } },
    },
    where: {
      profileId: input.profileId,
      status: "active",
      termId: application.posting.termId,
    },
  });

  if (!enrollment) {
    throw conflictError("The student holds no enrollment for this term.");
  }

  return {
    adviserId: enrollment.sectionCourse.adviserId,
    companyId: application.posting.companyId,
    id: enrollment.id,
  } satisfies { adviserId: string; companyId: string | null; id: string };
};

const latestEnrollment = async (
  client: TransactionClient,
  profileId: string
) => {
  const enrollment = await client.courseEnrollment.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true, sectionCourse: { select: { adviserId: true } } },
    where: { profileId, status: "active" },
  });

  if (!enrollment) {
    throw conflictError("The student holds no active enrollment.");
  }

  return {
    adviserId: enrollment.sectionCourse.adviserId,
    companyId: null,
    id: enrollment.id,
  } satisfies { adviserId: string; companyId: null; id: string };
};

const activePlacementId = async (client: TransactionClient, userId: string) => {
  const profileId = await profileIdFor(client, userId);

  const placement = await client.placement.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true },
    where: { profileId, status: "active" },
  });

  if (!placement) {
    throw conflictError("The student holds no active placement.");
  }

  return placement.id;
};
