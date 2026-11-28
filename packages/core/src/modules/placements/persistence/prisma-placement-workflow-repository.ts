import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type { DocumentType } from "../../documents/documents.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "../../notifications/notifications.public";
import type {
  ClearanceDetail,
  ClearanceRow,
  FolderDraftFileRow,
  FolderDraftFiles,
  FolderDraftRow,
  JournalRow,
  NarrativeRow,
  PlacementProgress,
  PlacementWorkflowRepositoryShape,
  WarQueueRow,
  WarReportRow,
  WarSubmissionRow,
} from "../application/ports/placement-workflow-repository";
import type {
  ClearanceStatus,
  ClearanceSubmissionDecision,
  NarrativeStatus,
  WarSubmissionStatus,
} from "../domain/lcc-workflow";
import {
  acceptsClearanceSubmission,
  clearanceDecisionIsComplete,
  clearanceEvidenceKinds,
  endOfWeek,
  hoursGate,
  narrativeStatuses,
  startOfWeek,
  weekMinutes,
  weekNumberFor,
} from "../domain/lcc-workflow";
import type { PlacementOverview } from "../domain/placement-views";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError => {
  if (cause instanceof AppError) {
    return cause;
  }
  const detail = cause instanceof Error ? cause.message : String(cause ?? "");
  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const profileIdFor = async (
  client: TransactionClient,
  userId: string
): Promise<string> => {
  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId },
  });
  if (!profile) {
    throw validationError("The student record is missing.");
  }
  return profile.id;
};

/**
 * Queue one student notice inside the current transaction.
 * A student record with no account holds no notice. The variables hold the
 * week or the status and the reason, and never a file or an ID number.
 */
const queueStudentNotice = async (
  client: TransactionClient,
  input: {
    profileId: string;
    relatedId: string;
    relatedType: string;
    template: (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];
    variables: Record<string, string>;
  }
): Promise<void> => {
  const profile = await client.studentProfile.findUnique({
    select: { email: true, userId: true },
    where: { id: input.profileId },
  });
  if (!profile?.userId) {
    return;
  }
  // The profile email is optional. The sign-in account holds the verified one.
  const account = profile.email
    ? null
    : await client.user.findUnique({
        select: { email: true },
        where: { id: profile.userId },
      });
  const email = profile.email ?? account?.email ?? "";
  const event = studentNoticeEvent({
    recipient: { email, userId: profile.userId },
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

/** The adviser name for one folder. Empty when the account is gone. */
const adviserNameOf = async (
  client: TransactionClient,
  adviserId: string
): Promise<string | null> => {
  const row = await client.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });
  return row?.name ?? null;
};

const toClearanceRow = (
  record: ClearanceRecord,
  adviserName: string | null
): ClearanceRow => {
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
      kind: row.kind as ClearanceRow["evidence"][number]["kind"],
      sizeBytes: row.document.sizeBytes,
    })),
    id: record.id,
    latestDecision: (latest?.decision as ClearanceSubmissionDecision) ?? null,
    latestRevision: latest?.revision ?? null,
    placementId: record.placement?.id ?? null,
    programCode: record.enrollment.sectionCourse.section.program.code,
    returnReason: latest?.returnReason ?? null,
    revisions: record.revisions
      .map((revision) => ({
        decidedAt: revision.decidedAt?.toISOString() ?? null,
        decision: revision.decision as ClearanceSubmissionDecision,
        evidence: revision.evidence.map((row) => ({
          documentId: row.documentId,
          fileName: row.document.fileName,
          kind: row.kind as ClearanceRow["evidence"][number]["kind"],
          sizeBytes: row.document.sizeBytes,
        })),
        id: revision.id,
        returnReason: revision.returnReason,
        revision: revision.revision,
        submittedAt: revision.submittedAt.toISOString(),
      }))
      .toSorted((left, right) => left.revision - right.revision),
    status: record.status as ClearanceStatus,
    studentName:
      `${record.enrollment.profile.firstName} ${record.enrollment.profile.lastName}`.trim(),
    submittedAt: latest?.submittedAt.toISOString() ?? null,
  };
};

const toClearanceDetail = (
  record: ClearanceRecord,
  adviserName: string | null
): ClearanceDetail => ({
  ...toClearanceRow(record, adviserName),
  outsideCompanyAddress: record.outsideCompanyAddress,
  outsideCompanyName: record.outsideCompanyName,
});

const readClearance = async (
  client: TransactionClient,
  clearanceId: string
): Promise<ClearanceRecord> => {
  const record = await client.placementClearance.findUnique({
    select: clearanceSelect,
    where: { id: clearanceId },
  });
  if (!record) {
    throw notFoundError("Clearance folder not found.");
  }
  return record;
};

/**
 * A repeat send while the adviser checks the folder returns the same receipt.
 * A returned folder accepts the next full set. Any other waiting state is a
 * conflict.
 */
const repeatClearanceReceipt = async (
  client: TransactionClient,
  pending: ClearanceRecord
): Promise<ClearanceDetail | null> => {
  const [waiting] = pending.revisions;
  const decision = (waiting?.decision as ClearanceSubmissionDecision) ?? null;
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

const toWarRow = (record: WarRecord): WarSubmissionRow => ({
  contentSha256: record.contentSha256,
  decidedAt: record.decidedAt?.toISOString() ?? null,
  documentId: record.documentId,
  id: record.id,
  recordedMinutes: record.recordedMinutes,
  reportId: record.report.id,
  returnReason: record.returnReason,
  revision: record.revision,
  status: record.status as WarSubmissionStatus,
  studentName:
    `${record.report.placement.profile.firstName} ${record.report.placement.profile.lastName}`.trim(),
  submittedAt: record.submittedAt.toISOString(),
  weekStart: record.report.weekStart.toISOString(),
});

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

const toNarrativeRow = (record: NarrativeRecord): NarrativeRow => ({
  decidedAt: record.decidedAt?.toISOString() ?? null,
  documentId: record.documentId,
  id: record.id,
  recordedMinutes: record.recordedMinutes,
  returnReason: record.returnReason,
  revision: record.revision,
  status: record.status as NarrativeStatus,
  submittedAt: record.submittedAt.toISOString(),
  targetMinutes: record.targetMinutes,
});

const warTotals = async (
  client: TransactionClient,
  placementId: string
): Promise<number> => {
  const total = await client.warSubmission.aggregate({
    _sum: { recordedMinutes: true },
    where: { placementId, status: "recorded" },
  });
  return total._sum.recordedMinutes ?? 0;
};

const targetMinutesFor = async (
  client: TransactionClient,
  placementId: string
): Promise<number | null> => {
  const placement = await client.placement.findUnique({
    select: { program: { select: { ojtTargetMinutes: true } } },
    where: { id: placementId },
  });
  return placement?.program.ojtTargetMinutes ?? null;
};

/** The file must belong to the record, hold the type, and be ready. */
/** The document type that each clearance evidence kind expects. */
const clearanceDocumentType: Record<string, DocumentType> = {
  company_acceptance: "company_acceptance",
  memorandum_of_agreement: "moa",
  statement_of_co_responsibility: "statement_of_co_responsibility",
};

/** The draft holds one slot for each folder item. A null slot holds no file. */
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

/** The draft view. A file whose record is gone drops out of the list. */
const toFolderDraftRow = async (
  client: TransactionClient,
  record: FolderDraftRecord
): Promise<FolderDraftRow> => {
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
  const files = slots.flatMap((slot): FolderDraftFileRow[] => {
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
    ];
  });
  return {
    files,
    outsideCompanyAddress: record.outsideCompanyAddress,
    outsideCompanyName: record.outsideCompanyName,
    route:
      record.route === "portal" || record.route === "outside"
        ? record.route
        : null,
    savedAt: record.updatedAt.toISOString(),
  };
};

/** An empty draft is no draft, so a read returns nothing to restore. */
const isEmptyDraft = (row: FolderDraftRow): boolean =>
  row.route === null &&
  row.outsideCompanyName === null &&
  row.outsideCompanyAddress === null &&
  row.files.length === 0;

/** Each saved file must belong to the student and hold the expected type. */
const requireDraftDocuments = async (
  client: TransactionClient,
  input: { files: FolderDraftFiles; profileId: string }
): Promise<void> => {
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

/**
 * The folder holds the signed acceptance, the sealed MOA, and the sealed SCR.
 * Each file must belong to the student profile and hold the expected type.
 */
const requireClearanceEvidence = async (
  client: TransactionClient,
  input: {
    evidence: readonly { documentId: string; kind: string }[];
    profileId: string;
  }
): Promise<void> => {
  const kinds = new Set(input.evidence.map((row) => row.kind));
  for (const kind of clearanceEvidenceKinds) {
    if (!kinds.has(kind)) {
      throw validationError(`Attach the ${kind.replaceAll("_", " ")} file.`);
    }
  }
  const types = input.evidence.map((row) => {
    const type = clearanceDocumentType[row.kind];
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
): Promise<void> => {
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

/** The adviser name, or an empty label when the account is gone. */
const adviserNameFor = async (
  client: TransactionClient,
  adviserId: string
): Promise<string> => {
  const row = await client.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });
  return row?.name ?? "";
};

/** A section scope that sits in the same school as the placement. */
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
    row.scopeId ? [row.scopeId] : []
  );
  if (sectionIds.length === 0) {
    return null;
  }
  return client.section.findFirst({
    select: { id: true },
    where: {
      id: { in: sectionIds },
      program: { institutionId: input.institutionId },
    },
  });
};

export const createPrismaPlacementWorkflowRepository = (
  db: Database
): PlacementWorkflowRepositoryShape => ({
  reassignAdviser: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not reassign the adviser."),
      try: () =>
        db.$transaction(async (tx) => {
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
          // The new adviser must hold an active adviser role for this school.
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
          // A section scope on another section of the same school also passes.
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
        }),
    }),

  decideClearance: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the folder check."),
      try: () =>
        db.$transaction(async (tx) => {
          const clearance = await readClearance(tx, input.clearanceId);
          if (clearance.adviserId !== input.actor.userId) {
            throw notFoundError("Clearance folder not found.");
          }
          if (clearance.status !== "pending") {
            throw conflictError("The folder already holds a decision.");
          }
          const [latest] = clearance.revisions;
          if (!latest || latest.decision !== "in_review") {
            throw conflictError(
              "The folder holds no copy that waits for a check."
            );
          }
          // The adviser decides the copy that the screen shows. The call
          // already holds a valid revision, so a newer copy needs a fresh read.
          if (input.expectedRevision !== latest.revision) {
            throw conflictError(
              `A newer copy arrived. Revision ${latest.revision} waits for a check.`
            );
          }
          const startsAt = input.startsAt ? new Date(input.startsAt) : null;
          const endsAt = input.endsAt ? new Date(input.endsAt) : null;
          const problem = clearanceDecisionIsComplete({
            decision: input.decision,
            endsAt,
            reason: input.reason,
            startsAt,
            supervisorName: input.supervisorName,
          });
          if (problem) {
            throw validationError(problem);
          }
          const decided = {
            decidedAt: new Date(),
            decidedById: input.actor.userId,
          };
          if (input.decision === "return") {
            await tx.clearanceSubmission.update({
              data: {
                ...decided,
                decision: "returned",
                returnReason: input.reason,
              },
              where: { id: latest.id },
            });
            await appendAuditRow(tx, {
              action: "clearance.return",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { revision: latest.revision },
              outcome: "done",
              reason: input.reason,
              targetId: clearance.id,
              targetType: "clearance_submission",
            });
            await queueStudentNotice(tx, {
              profileId: clearance.enrollment.profileId,
              relatedId: clearance.id,
              relatedType: "clearance_submission",
              template: studentNoticeTemplates.clearanceReturned,
              variables: { reason: input.reason, status: "returned" },
            });
            return toClearanceDetail(
              await readClearance(tx, clearance.id),
              await adviserNameOf(tx, clearance.adviserId)
            );
          }

          await tx.clearanceSubmission.update({
            data: { ...decided, decision: "cleared" },
            where: { id: latest.id },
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
              // A clearance placement reads the live program target.
              courseHours: null,
              endsAt: endsAt as Date,
              profileId: clearance.enrollment.profileId,
              programId: clearance.enrollment.sectionCourse.section.programId,
              sectionCourseCode:
                clearance.enrollment.sectionCourse.section.code,
              sectionCourseId: clearance.enrollment.sectionCourseId,
              startsAt: startsAt as Date,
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
              revision: latest.revision,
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
        }),
    }),

  decideNarrative: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not save the report decision."),
      try: () =>
        db.$transaction(async (tx) => {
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
          if (
            !submission ||
            submission.placement.adviserId !== input.actor.userId
          ) {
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
            await tx.narrativeSubmission.update({
              data: {
                ...decided,
                returnReason: input.reason,
                status: "returned",
              },
              where: { id: submission.id },
            });
            await appendAuditRow(tx, {
              action: "narrative.return",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { revision: submission.revision },
              outcome: "done",
              reason: input.reason,
              targetId: submission.id,
              targetType: "narrative_report",
            });
            await queueStudentNotice(tx, {
              profileId: submission.placement.profileId,
              relatedId: submission.id,
              relatedType: "narrative_report",
              template: studentNoticeTemplates.narrativeReturned,
              variables: { reason: input.reason, status: "returned" },
            });
            return toNarrativeRow(
              await tx.narrativeSubmission.findUniqueOrThrow({
                select: narrativeSelect,
                where: { id: submission.id },
              })
            );
          }

          const recordedMinutes = await warTotals(tx, submission.placementId);
          const targetMinutes = await targetMinutesFor(
            tx,
            submission.placementId
          );
          const gate = hoursGate({ recordedMinutes, targetMinutes });
          if (!gate.open) {
            throw conflictError(
              gate.reason ?? "The report cannot be accepted."
            );
          }
          if (submission.placement.status !== "active") {
            throw conflictError("The placement is not active.");
          }
          await tx.narrativeSubmission.update({
            data: {
              ...decided,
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
          // An acceptance holds no reason. The notice names the state only.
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
        }),
    }),

  decideWar: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not save the report decision."),
      try: () =>
        db.$transaction(async (tx) => {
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
          if (input.decision === "return") {
            await tx.warSubmission.update({
              data: {
                ...decided,
                recordedMinutes: null,
                returnReason: input.reason,
                status: "returned",
              },
              where: { id: submission.id },
            });
            await appendAuditRow(tx, {
              action: "weekly_report.return",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                revision: submission.revision,
                wasRecorded: submission.status,
              },
              outcome: "done",
              reason: input.reason,
              targetId: submission.id,
              targetType: "war_submission",
            });
            await queueStudentNotice(tx, {
              profileId: submission.report.placement.profileId,
              relatedId: submission.id,
              relatedType: "war_submission",
              template: studentNoticeTemplates.warReturned,
              variables: {
                reason: input.reason,
                status: "returned",
                week: String(submission.report.weekNumber),
              },
            });
          } else {
            if (submission.status === "recorded") {
              throw conflictError("The report already counts.");
            }
            if (submission.status !== "in_review") {
              throw conflictError("The report is not under review.");
            }
            await tx.warSubmission.update({
              data: {
                ...decided,
                recordedMinutes: input.recordedMinutes,
                status: "recorded",
              },
              where: { id: submission.id },
            });
            await appendAuditRow(tx, {
              action: "weekly_report.record",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                recordedMinutes: input.recordedMinutes,
                revision: submission.revision,
              },
              outcome: "done",
              targetId: submission.id,
              targetType: "war_submission",
            });
            await queueStudentNotice(tx, {
              profileId: submission.report.placement.profileId,
              relatedId: submission.id,
              relatedType: "war_submission",
              template: studentNoticeTemplates.warRecorded,
              variables: {
                minutes: String(input.recordedMinutes ?? 0),
                status: "recorded",
                week: String(submission.report.weekNumber),
              },
            });
          }
          return toWarRow(
            await tx.warSubmission.findUniqueOrThrow({
              select: warSelect,
              where: { id: submission.id },
            })
          );
        }),
    }),

  deleteJournalEntry: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not delete the note."),
      try: () =>
        db.$transaction(async (tx) => {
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
      try: () =>
        db.$transaction(async (tx) => {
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
          // The draft holds the day rows, and the report refuses a delete
          // while a draft points at it. Remove the draft first.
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
      try: () =>
        db.$transaction(async (tx) => {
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
          return toFolderDraftRow(tx, saved);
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
        const records = await db.placementClearance.findMany({
          orderBy: { createdAt: "desc" },
          select: clearanceSelect,
          where: {
            ...scoped,
            ...(input.status ? { status: input.status } : {}),
          },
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
        return entries.map((entry): JournalRow => ({
          body: entry.body,
          entryDate: entry.entryDate.toISOString(),
          id: entry.id,
          updatedAt: entry.updatedAt.toISOString(),
        }));
      },
    }),

  listNarratives: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the reports."),
      try: async () => {
        const adviserScope = {
          placement: { adviserId: input.actor.userId },
          status: "in_review" as const,
        };
        const studentScope = {
          placement: { profile: { userId: input.actor.userId } },
          status: { in: [...narrativeStatuses] },
        };
        let where: Record<string, unknown> = {};
        if (input.actor.role === "adviser") {
          where = adviserScope;
        }
        if (input.actor.role === "student") {
          where = studentScope;
        }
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
      catch: (cause) => asAppError(cause, "Could not read the signed reports."),
      try: async () => {
        const adviserScope = {
          placement: { adviserId: input.actor.userId },
        };
        const studentScope = {
          placement: { profile: { userId: input.actor.userId } },
        };
        let scope: Record<string, unknown> = {};
        if (input.actor.role === "adviser") {
          scope = adviserScope;
        }
        if (input.actor.role === "student") {
          scope = studentScope;
        }
        const records = await db.warSubmission.findMany({
          orderBy: { submittedAt: "asc" },
          select: warSelect,
          where: { ...scope, status: "in_review" },
        });
        return records.map((record): WarQueueRow => ({
          ...toWarRow(record),
          placementId: record.report.placement.id,
        }));
      },
    }),

  listWarReports: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the weekly reports."),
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
        return records.map((record): WarReportRow => ({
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
        }));
      },
    }),

  requestClearance: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not submit the folder."),
      try: () =>
        db.$transaction(async (tx) => {
          const profileId = await profileIdFor(tx, input.actorId);
          const enrollment = input.applicationId
            ? await enrollmentForApplication(tx, {
                applicationId: input.applicationId,
                profileId,
              })
            : await latestEnrollment(tx, profileId);
          const pending = await tx.placementClearance.findFirst({
            orderBy: { createdAt: "desc" },
            select: clearanceSelect,
            where: { enrollmentId: enrollment.id, status: "pending" },
          });
          if (pending) {
            const receipt = await repeatClearanceReceipt(tx, pending);
            if (receipt) {
              return receipt;
            }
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
                  applicationId: input.applicationId,
                  companyId: input.applicationId ? enrollment.companyId : null,
                  enrollmentId: enrollment.id,
                  outsideCompanyAddress: input.outsideHost?.address ?? null,
                  outsideCompanyName: input.outsideHost?.name ?? null,
                },
                select: { id: true },
              });
          const target =
            pending ?? (await readClearance(tx, created?.id ?? ""));
          const revision = (target.revisions[0]?.revision ?? 0) + 1;
          await tx.clearanceSubmission.create({
            data: {
              clearanceId: target.id,
              revision,
              submittedById: input.actorId,
              ...(input.evidence.length > 0
                ? {
                    evidence: {
                      create: input.evidence.map((row) => ({
                        documentId: row.documentId,
                        kind: row.kind,
                      })),
                    },
                  }
                : {}),
            },
          });
          await appendAuditRow(tx, {
            action: "clearance.submit",
            actorId: input.actorId,
            actorRole: "student",
            metadata: {
              applicationId: input.applicationId,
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
        }),
    }),

  saveJournalEntry: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the note."),
      try: () =>
        db.$transaction(async (tx) => {
          const profileId = await profileIdFor(tx, input.actorId);
          const placementId = await activePlacementId(tx, input.actorId);
          if (input.entryId) {
            const owned = await tx.journalEntry.findFirst({
              select: { id: true },
              where: { id: input.entryId, placement: { profileId } },
            });
            if (!owned) {
              throw notFoundError("Note not found.");
            }
            const updated = await tx.journalEntry.update({
              data: { body: input.body, entryDate: new Date(input.entryDate) },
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
            select: { body: true, entryDate: true, id: true, updatedAt: true },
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
      try: () =>
        db.$transaction(async (tx) => {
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
          // One statement per day keeps the ids in the input order.
          const createdRows = await tx.$transaction(
            dayRows.map((data) =>
              tx.warDraftDay.create({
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
      try: () =>
        db.$transaction(async (tx) => {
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
      try: () =>
        db.$transaction(async (tx) => {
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
          if (duplicate) {
            // A repeated send of the same file for the same week is a retry.
            // It answers with the week on record, so the hours count once.
            const sameWeek =
              startOfWeek(duplicate.report.weekStart).getTime() ===
              startOfWeek(new Date(input.weekStart)).getTime();
            if (sameWeek) {
              return toWarRow(duplicate);
            }
            throw conflictError(
              "This signed report is already on file for another week. It counts once."
            );
          }
          await requireRecordFile(tx, {
            documentId: input.documentId,
            ownerId: placementId,
            ownerType: "placement",
            type: "weekly_report",
          });
          const weekStart = new Date(input.weekStart);
          const weekEnd = endOfWeek(weekStart);
          const overlap = await tx.weeklyAccomplishmentReport.findFirst({
            select: { id: true, weekStart: true },
            where: {
              placementId,
              weekEnd: { gte: weekStart },
              weekStart: { lte: weekEnd },
            },
          });
          if (overlap && overlap.weekStart.getTime() !== weekStart.getTime()) {
            throw conflictError("The week overlaps another report.");
          }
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
          const current = await tx.warSubmission.findFirst({
            orderBy: { revision: "desc" },
            select: { revision: true, status: true },
            where: { reportId: report.id },
          });
          if (
            current?.status === "in_review" ||
            current?.status === "recorded"
          ) {
            throw conflictError(
              current.status === "recorded"
                ? "The report already counts. The adviser returns it before a new signed copy."
                : "The adviser holds the signed copy."
            );
          }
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
        }),
    }),
});

/** The live enrollment of one student for the portal route. */
const enrollmentForApplication = async (
  client: TransactionClient,
  input: { applicationId: string; profileId: string }
): Promise<{
  adviserId: string;
  companyId: string | null;
  id: string;
}> => {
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
  };
};

/** The live enrollment of one student for the outside route. */
const latestEnrollment = async (
  client: TransactionClient,
  profileId: string
): Promise<{ adviserId: string; companyId: null; id: string }> => {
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
  };
};

/** The live placement of the student. The journal and WAR hang on it. */
const activePlacementId = async (
  client: TransactionClient,
  userId: string
): Promise<string> => {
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
