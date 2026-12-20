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
  ClearanceEvidenceInput,
  ClearanceRow,
  FolderDraftFileRow,
  FolderDraftRow,
  PlacementWorkflowRepositoryContract,
} from "@core/modules/placements/application/ports/placement-workflow-repository";
import type {
  ClearanceDecision,
  ClearanceEvidenceKind,
} from "@core/modules/placements/domain/lcc-workflow";
import {
  clearanceDecisionIsComplete,
  clearanceEvidenceKinds,
} from "@core/modules/placements/domain/lcc-workflow";
import type { PlacementStatusView } from "@core/modules/placements/domain/placement-views";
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

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | null | undefined
): value is T =>
  value !== null &&
  value !== undefined &&
  values.some((candidate) => candidate === value);

const kindOf = (value: string | null) =>
  isOneOf(clearanceEvidenceKinds, value) ? value : null;

const optionalText = (value: string | null) =>
  value === null || value.trim().length === 0 ? null : value.trim();

const optionalDate = (value: string | null) => {
  if (value === null || value.trim().length === 0) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const placementStatusToDomain: (status: string) => PlacementStatusView = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "cancelled" || status === "terminated") {
    return "ended";
  }

  return "active";
};

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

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

const readPlacementBySlug = async (client: TransactionClient, slug: string) => {
  const placement = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { slug },
  });

  if (placement === null) {
    throw notFoundError("Placement not found.");
  }

  return placement;
};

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

const latestEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const enrollment = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: {
      id: true,
      program: { select: { institutionId: true, requiredHoursDefault: true } },
      programId: true,
      sectionId: true,
      student: { select: { email: true } },
      termId: true,
    },
    where: { status: "enrolled", studentId },
  });

  if (enrollment === null) {
    throw conflictError("The student holds no active enrollment.");
  }

  return enrollment;
};

const adviserIdForScope = async (
  client: TransactionClient,
  input: {
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  const ors: Prisma.AdviserAssignmentWhereInput[] = [];

  if (input.sectionId !== null) {
    ors.push({ sectionId: input.sectionId });
  }

  if (input.programId !== null) {
    ors.push({ programId: input.programId });
  }

  if (input.termId !== null) {
    ors.push({ termId: input.termId });
  }

  if (ors.length === 0) {
    return null;
  }

  const assignment = await client.adviserAssignment.findFirst({
    orderBy: { createdAt: "desc" },
    select: { adviserId: true },
    where: { OR: ors, status: "active" },
  });

  return assignment?.adviserId ?? null;
};

const adviserHasScopeAssignment = async (
  client: TransactionClient,
  input: {
    adviserId: bigint;
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  const ors: Prisma.AdviserAssignmentWhereInput[] = [];

  if (input.sectionId !== null) {
    ors.push({ sectionId: input.sectionId });
  }

  if (input.programId !== null) {
    ors.push({ programId: input.programId });
  }

  if (input.termId !== null) {
    ors.push({ termId: input.termId });
  }

  if (ors.length === 0) {
    return false;
  }

  const assignment = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: { adviserId: input.adviserId, OR: ors, status: "active" },
  });

  return assignment !== null;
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
  kind?: ClearanceEvidenceKind | undefined;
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

const clearanceRequirementSlug = (placementSlug: string) =>
  `clearance-folder-${placementSlug}`;

const appendVersions = async (
  client: TransactionClient,
  input: {
    files: { fileId: bigint; kind?: ClearanceEvidenceKind }[];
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

const evidenceOf: (versions: VersionRecord[]) => FolderDraftFileRow[] = (
  versions
) =>
  versions.flatMap((version, index) => {
    const kind: ClearanceEvidenceKind | undefined =
      kindOf(paramsOf(version.submissionNotes).get("kind")) ??
      clearanceEvidenceKinds[index];

    if (kind === undefined) {
      return [];
    }

    return [
      {
        documentId: version.file.slug,
        fileName: version.file.originalFilename,
        kind,
        sizeBytes: Number(version.file.sizeBytes),
      },
    ];
  });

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

const clearanceDecisionForStatus = (status: string) => {
  if (status === "approved") {
    return "cleared";
  }

  if (status === "needs_revision" || status === "rejected") {
    return "returned";
  }

  if (status === "submitted" || status === "under_review") {
    return "in_review";
  }

  return null;
};

const clearanceRevisionRows = (
  record: SubmissionRecord,
  latestRevision: number | undefined,
  latestDecision: ClearanceRow["latestDecision"]
) =>
  revisionGroupsOf(record.documentSubmissionVersions).map((entry) => {
    const isLatest = entry.revision === latestRevision;
    const [first] = entry.group;

    return {
      decidedAt: isLatest ? (record.reviewedAt?.toISOString() ?? null) : null,
      decision: isLatest
        ? (latestDecision ?? "in_review")
        : ("returned" as const),
      evidence: evidenceOf(entry.group),
      id: record.slug,
      returnReason:
        isLatest && latestDecision === "returned"
          ? record.reviewFeedback
          : null,
      revision: entry.revision,
      submittedAt: (first?.createdAt ?? record.createdAt).toISOString(),
    };
  });

const clearanceSubmittedAtOf = (
  record: SubmissionRecord,
  latest: { group: VersionRecord[] } | undefined
) =>
  record.status === "pending_submission"
    ? null
    : (record.submittedAt?.toISOString() ??
      latest?.group[0]?.createdAt.toISOString() ??
      null);

const toClearanceRow = (record: SubmissionRecord) => {
  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const latest = groups.at(-1);

  const latestDecision: "in_review" | "returned" | "cleared" | null =
    clearanceDecisionForStatus(record.status);

  const status: "pending" | "cleared" | "cancelled" =
    record.status === "approved" ? "cleared" : "pending";

  const revisions = clearanceRevisionRows(
    record,
    latest?.revision,
    latestDecision
  );

  return {
    adviserName: record.placement.adviser?.name ?? null,
    applicationId: record.placement.application?.slug ?? null,
    companyId: record.placement.company.slug,
    companyName: record.placement.company.registeredName,
    evidence: latest === undefined ? [] : evidenceOf(latest.group),
    id: record.slug,
    latestDecision,
    latestRevision: latest?.revision ?? null,
    placementId: record.placement.slug,
    programCode: record.placement.program.abbreviation,
    returnReason: latestDecision === "returned" ? record.reviewFeedback : null,
    revisions,
    status,
    studentName: record.placement.student.name,
    submittedAt: clearanceSubmittedAtOf(record, latest),
  };
};

const outsideOf = (record: SubmissionRecord) => {
  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const latest = groups.at(-1);
  const [first] = latest?.group ?? [];

  if (first === undefined) {
    return { outsideCompanyAddress: null, outsideCompanyName: null };
  }

  const params = paramsOf(first.submissionNotes);

  return {
    outsideCompanyAddress: params.get("outsideAddress"),
    outsideCompanyName: params.get("outsideName"),
  };
};

const toClearanceDetail = (record: SubmissionRecord) => ({
  ...toClearanceRow(record),
  ...outsideOf(record),
});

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

const validateEvidence = async (
  client: TransactionClient,
  input: {
    evidence: readonly ClearanceEvidenceInput[];
    studentId: bigint;
  }
) => {
  const kinds = new Set(input.evidence.map((row) => row.kind));

  for (const kind of clearanceEvidenceKinds) {
    if (!kinds.has(kind)) {
      throw validationError(`Attach the ${kind.replaceAll("_", " ")} file.`);
    }
  }

  const files = await Promise.all(
    input.evidence.map(async (row) => ({
      file: await requireOwnedCleanFile(client, {
        slug: row.documentId,
        uploaderId: input.studentId,
      }),
      kind: row.kind,
    }))
  );

  return files;
};

const createPortalPlacement = async (
  client: TransactionClient,
  input: {
    application: {
      enrollmentId: bigint | null;
      id: bigint;
      posting: {
        companyId: bigint;
        id: bigint;
        location: string;
        positionTitle: string;
        postingPrograms: { programId: bigint }[];
        schedule: string | null;
        workArrangement: "onsite";
      };
      studentId: bigint;
    };
    studentId: bigint;
  }
) => {
  const enrollment =
    input.application.enrollmentId === null
      ? await latestEnrollmentFor(client, input.studentId)
      : await client.enrollment.findUnique({
          select: {
            id: true,
            program: {
              select: { institutionId: true, requiredHoursDefault: true },
            },
            programId: true,
            sectionId: true,
            student: { select: { email: true } },
            termId: true,
          },
          where: { id: input.application.enrollmentId },
        });

  if (enrollment === null) {
    throw validationError("The student record is missing.");
  }

  const programId =
    enrollment.programId ??
    input.application.posting.postingPrograms[0]?.programId;

  if (programId === undefined || programId === null) {
    throw validationError("The student record is missing.");
  }

  const program = await client.program.findUnique({
    select: { requiredHoursDefault: true },
    where: { id: programId },
  });

  if (program === null) {
    throw validationError("The student record is missing.");
  }

  const adviserId = await adviserIdForScope(client, {
    programId,
    sectionId: enrollment.sectionId,
    termId: enrollment.termId,
  });

  const created = await client.placement.create({
    data: {
      adviserId,
      applicationId: input.application.id,
      companyId: input.application.posting.companyId,
      enrollmentId: enrollment.id,
      positionTitle: input.application.posting.positionTitle,
      postingId: input.application.posting.id,
      programId,
      requiredHoursSnapshot: program.requiredHoursDefault,
      schedule: input.application.posting.schedule,
      slug: randomUUID(),
      source: "internal",
      status: "pending_requirements",
      studentId: input.studentId,
      workArrangement: input.application.posting.workArrangement,
      workLocation: input.application.posting.location,
    },
    select: { slug: true },
  });

  return await readPlacementBySlug(client, created.slug);
};

const placementForApplication = async (
  client: TransactionClient,
  input: { applicationSlug: string; studentId: bigint }
) => {
  const application = await client.application.findUnique({
    select: {
      enrollmentId: true,
      id: true,
      posting: {
        select: {
          companyId: true,
          id: true,
          location: true,
          positionTitle: true,
          postingPrograms: { select: { programId: true } },
          schedule: true,
          workArrangement: true,
        },
      },
      status: true,
      studentId: true,
    },
    where: { slug: input.applicationSlug },
  });

  if (application === null || application.studentId !== input.studentId) {
    throw notFoundError("Application not found.");
  }

  if (application.status !== "offer_accepted") {
    throw conflictError("The offer is not accepted yet.");
  }

  const existing = await client.placement.findUnique({
    select: placementCoreSelect,
    where: { applicationId: application.id },
  });

  if (existing !== null) {
    return existing;
  }

  return await createPortalPlacement(client, {
    application,
    studentId: input.studentId,
  });
};

const placementForOutside = async (
  client: TransactionClient,
  input: {
    acceptanceFileId: bigint;
    outsideHost: { address: string; name: string };
    studentId: bigint;
  }
) => {
  const existing = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementCoreSelect,
    where: {
      source: "external",
      status: { in: [...ongoingStatuses] },
      studentId: input.studentId,
    },
  });

  if (existing !== null) {
    return existing;
  }

  const enrollment = await latestEnrollmentFor(client, input.studentId);

  const company = await client.company.create({
    data: {
      address: input.outsideHost.address,
      contactEmail: enrollment.student.email,
      contactPhone: "",
      industry: "Other",
      institutionId: enrollment.program.institutionId,
      registeredName: input.outsideHost.name,
      slug: randomUUID(),
      source: "student_submitted",
      status: "draft",
      submittedById: input.studentId,
    },
    select: { id: true },
  });

  const external = await client.externalPlacementRequest.create({
    data: {
      companyId: company.id,
      companyReviewStatus: "not_required",
      enrollmentId: enrollment.id,
      positionTitle: "On-the-Job Training",
      proofOfAcceptanceFileId: input.acceptanceFileId,
      slug: randomUUID(),
      status: "submitted",
      studentId: input.studentId,
      submittedAt: new Date(),
      workLocation: input.outsideHost.address,
    },
    select: { id: true },
  });

  const adviserId = await adviserIdForScope(client, {
    programId: enrollment.programId,
    sectionId: enrollment.sectionId,
    termId: enrollment.termId,
  });

  const created = await client.placement.create({
    data: {
      adviserId,
      companyId: company.id,
      enrollmentId: enrollment.id,
      externalRequestId: external.id,
      positionTitle: "On-the-Job Training",
      programId: enrollment.programId,
      requiredHoursSnapshot: enrollment.program.requiredHoursDefault,
      sectionId: enrollment.sectionId,
      slug: randomUUID(),
      source: "external",
      status: "pending_requirements",
      studentId: input.studentId,
      workLocation: input.outsideHost.address,
    },
    select: { slug: true },
  });

  return await readPlacementBySlug(client, created.slug);
};

interface RequestClearanceInput {
  actorId: string;
  applicationId: string | null;
  evidence: readonly ClearanceEvidenceInput[];
  outsideHost: { address: string; name: string } | null;
}

interface EvidenceFile {
  file: FileRecord;
  kind: ClearanceEvidenceKind;
}

const placementForClearance = async (
  tx: TransactionClient,
  input: {
    acceptanceFileId: bigint;
    applicationSlug: string | null;
    outsideHost: { address: string; name: string } | null;
    studentId: bigint;
  }
) => {
  if (input.applicationSlug === null) {
    return await placementForOutside(tx, {
      acceptanceFileId: input.acceptanceFileId,
      outsideHost: input.outsideHost ?? { address: "", name: "" },
      studentId: input.studentId,
    });
  }

  return await placementForApplication(tx, {
    applicationSlug: input.applicationSlug,
    studentId: input.studentId,
  });
};

const receiptForExistingClearance = (existing: SubmissionRecord | null) => {
  if (existing === null) {
    return null;
  }

  if (existing.status === "submitted" || existing.status === "under_review") {
    return toClearanceDetail(existing);
  }

  if (existing.status === "approved") {
    throw conflictError("The folder already holds a clearance.");
  }

  return null;
};

const revisionForClearance = (
  existing: SubmissionRecord | null,
  isDraft: boolean
) => {
  if (existing === null) {
    return 1;
  }

  return isDraft
    ? Math.max(1, latestRevisionOf(existing))
    : latestRevisionOf(existing) + 1;
};

const clearanceNotes = (
  input: RequestClearanceInput,
  revision: number,
  route: string
) => ({
  outsideCompanyAddress: input.outsideHost?.address ?? null,
  outsideCompanyName: input.outsideHost?.name ?? null,
  revision,
  route,
});

const auditClearanceSubmit = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    evidenceCount: number;
    revision: number;
    slug: string;
  }
) => {
  await appendAuditRow(tx, {
    action: "clearance.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { evidenceCount: input.evidenceCount, revision: input.revision },
    outcome: "done",
    targetId: input.slug,
    targetType: "document_submission",
  });
};

const submitNewClearance = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    files: EvidenceFile[];
    placement: PlacementRecord;
    request: RequestClearanceInput;
    requirementId: bigint;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  const created = await tx.documentSubmission.create({
    data: {
      placementId: input.placement.id,
      requirementId: input.requirementId,
      slug: randomUUID(),
      status: "submitted",
      studentId: input.studentId,
      submittedAt: new Date(),
    },
    select: submissionSelect,
  });

  await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: created.id,
    uploadedById: input.studentId,
  });
  await auditClearanceSubmit(tx, {
    actorId: input.actorId,
    evidenceCount: input.files.length,
    revision: input.revision,
    slug: created.slug,
  });

  return toClearanceDetail(await readSubmission(tx, created.slug));
};

const promoteDraftClearance = async (
  tx: TransactionClient,
  input: {
    existing: SubmissionRecord;
    files: EvidenceFile[];
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  const groups = revisionGroupsOf(input.existing.documentSubmissionVersions);
  const draftGroup = groups.at(-1);

  const matchesDraft =
    draftGroup !== undefined &&
    draftGroup.revision === input.revision &&
    evidenceOf(draftGroup.group).length === input.files.length;

  if (matchesDraft) {
    await tx.documentSubmission.update({
      data: { status: "submitted", submittedAt: new Date() },
      where: { id: input.existing.id },
    });

    return;
  }

  await tx.documentSubmissionVersion.deleteMany({
    where: {
      id: {
        in: input.existing.documentSubmissionVersions
          .filter(
            (version) =>
              revisionOfNotes(version.submissionNotes) === input.revision
          )
          .map((version) => version.id),
      },
    },
  });
  await tx.documentSubmission.update({
    data: { status: "submitted", submittedAt: new Date() },
    where: { id: input.existing.id },
  });
  await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: input.existing.id,
    uploadedById: input.studentId,
  });
};

const resubmitClearance = async (
  tx: TransactionClient,
  input: {
    existing: SubmissionRecord;
    files: EvidenceFile[];
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  await tx.documentSubmission.update({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: new Date(),
    },
    where: { id: input.existing.id },
  });
  await appendVersions(tx, {
    files: input.files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: clearanceNotes(input.request, input.revision, input.route),
    submissionId: input.existing.id,
    uploadedById: input.studentId,
  });
};

const submitExistingClearance = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    existing: SubmissionRecord;
    files: EvidenceFile[];
    isDraft: boolean;
    request: RequestClearanceInput;
    revision: number;
    route: string;
    studentId: bigint;
  }
) => {
  await (input.isDraft
    ? promoteDraftClearance(tx, input)
    : resubmitClearance(tx, input));

  await auditClearanceSubmit(tx, {
    actorId: input.actorId,
    evidenceCount: input.files.length,
    revision: input.revision,
    slug: input.existing.slug,
  });

  return toClearanceDetail(await readSubmission(tx, input.existing.slug));
};

const requestClearanceTx = async (
  tx: TransactionClient,
  input: RequestClearanceInput
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const files = await validateEvidence(tx, {
    evidence: input.evidence,
    studentId,
  });

  const acceptance = files.find((row) => row.kind === "company_acceptance");

  if (acceptance === undefined) {
    throw validationError("Attach the company acceptance file.");
  }

  const applicationSlug = optionalText(input.applicationId);

  const placement = await placementForClearance(tx, {
    acceptanceFileId: acceptance.file.id,
    applicationSlug,
    outsideHost: input.outsideHost,
    studentId,
  });

  const termId = placement.enrollment?.termId ?? null;

  const requirement = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Clearance folder",
    placement,
    slug: clearanceRequirementSlug(placement.slug),
    stage: "pre_deployment",
    termId,
  });

  const existing = await findSubmissionFor(tx, {
    placementId: placement.id,
    requirementSlug: clearanceRequirementSlug(placement.slug),
  });

  const receipt = receiptForExistingClearance(existing);

  if (receipt !== null) {
    return receipt;
  }

  const route = applicationSlug === null ? "outside" : "portal";

  const isDraft = existing !== null && existing.status === "pending_submission";

  const revision = revisionForClearance(existing, isDraft);

  if (existing === null) {
    return await submitNewClearance(tx, {
      actorId: input.actorId,
      files,
      placement,
      request: input,
      requirementId: requirement.id,
      revision,
      route,
      studentId,
    });
  }

  return await submitExistingClearance(tx, {
    actorId: input.actorId,
    existing,
    files,
    isDraft,
    request: input,
    revision,
    route,
    studentId,
  });
};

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

const returnClearanceDecisionTx = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    decided: DecideClearanceInput;
    latestRevision: number;
    now: Date;
    record: SubmissionRecord;
  }
) => {
  await tx.documentSubmission.update({
    data: {
      reviewFeedback: input.decided.reason,
      reviewedAt: input.now,
      reviewedById: input.actorId,
      status: "needs_revision",
    },
    where: { id: input.record.id },
  });
  await appendAuditRow(tx, {
    action: "clearance.return",
    actorId: input.decided.actor.userId,
    actorRole: input.decided.actor.role,
    metadata: { revision: input.latestRevision },
    outcome: "done",
    reason: input.decided.reason,
    targetId: input.record.slug,
    targetType: "document_submission",
  });
  await queueStudentNotice(tx, {
    relatedId: input.record.slug,
    relatedType: "document_submission",
    student: input.record.placement.student,
    template: studentNoticeTemplates.clearanceReturned,
    variables: { reason: input.decided.reason, status: "returned" },
  });

  return toClearanceDetail(await readSubmission(tx, input.record.slug));
};

const clearClearanceDecisionTx = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    decided: DecideClearanceInput;
    endsAt: Date;
    latestRevision: number;
    now: Date;
    record: SubmissionRecord;
    startsAt: Date;
  }
) => {
  const groups = revisionGroupsOf(input.record.documentSubmissionVersions);
  const latestGroup = groups.at(-1);
  const approvedVersion = latestGroup?.group.at(-1);
  await tx.documentSubmission.update({
    data: {
      approvedVersionId: approvedVersion?.id ?? null,
      reviewFeedback: null,
      reviewedAt: input.now,
      reviewedById: input.actorId,
      status: "approved",
    },
    where: { id: input.record.id },
  });

  const deployedAt =
    input.startsAt.getTime() <= input.now.getTime() ? input.now : null;

  await tx.placement.update({
    data: {
      deployedAt,
      officialCompletionDate: input.endsAt,
      officialStartDate: input.startsAt,
      status: "active",
      supervisorName: input.decided.supervisorName.trim(),
    },
    where: { id: input.record.placement.id },
  });

  if (input.record.placement.externalRequestId !== null) {
    await tx.externalPlacementRequest.update({
      data: {
        adviserReviewReason: null,
        decidedAt: input.now,
        reviewedByAdviserId: input.actorId,
        status: "confirmed",
      },
      where: { id: input.record.placement.externalRequestId },
    });
  }

  await appendAuditRow(tx, {
    action: "clearance.clear",
    actorId: input.decided.actor.userId,
    actorRole: input.decided.actor.role,
    metadata: {
      applicationId: input.record.placement.application?.slug ?? null,
      revision: input.latestRevision,
    },
    outcome: "done",
    targetId: input.record.slug,
    targetType: "document_submission",
  });
  await queueStudentNotice(tx, {
    relatedId: input.record.slug,
    relatedType: "document_submission",
    student: input.record.placement.student,
    template: studentNoticeTemplates.clearanceCleared,
    variables: { status: "cleared" },
  });

  return toClearanceDetail(await readSubmission(tx, input.record.slug));
};

const decideClearanceTx = async (
  tx: TransactionClient,
  input: DecideClearanceInput
) => {
  const record = await readSubmission(tx, input.clearanceId);

  if (!record.requirement.slug.startsWith("clearance-folder")) {
    throw notFoundError("Clearance folder not found.");
  }

  const actorId = actorBigInt(input.actor);

  if (
    actorId === null ||
    record.placement.adviserId === null ||
    record.placement.adviserId !== actorId
  ) {
    throw notFoundError("Clearance folder not found.");
  }

  if (record.status !== "submitted" && record.status !== "under_review") {
    throw conflictError("The folder holds no copy that waits for a check.");
  }

  const latestRevision = latestRevisionOf(record);

  if (input.expectedRevision !== latestRevision) {
    throw conflictError(
      `A newer copy arrived. Revision ${latestRevision} waits for a check.`
    );
  }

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

  const now = new Date();

  if (input.decision === "return") {
    return await returnClearanceDecisionTx(tx, {
      actorId,
      decided: input,
      latestRevision,
      now,
      record,
    });
  }

  if (startsAt === null || endsAt === null) {
    throw validationError(
      "Enter the start and end dates from the acceptance form."
    );
  }

  return await clearClearanceDecisionTx(tx, {
    actorId,
    decided: input,
    endsAt,
    latestRevision,
    now,
    record,
    startsAt,
  });
};

const folderDraftsFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placement = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementCoreSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });

  if (placement === null) {
    return null;
  }

  const submission = await findSubmissionFor(client, {
    placementId: placement.id,
    requirementSlug: clearanceRequirementSlug(placement.slug),
  });

  return { placement, submission };
};

const draftRowOf = (record: SubmissionRecord) => {
  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const latest = groups.at(-1);
  const [first] = latest?.group ?? [];
  const params = paramsOf(first?.submissionNotes ?? null);
  const routeValue = params.get("route");

  const row: FolderDraftRow = {
    files: latest === undefined ? [] : evidenceOf(latest.group),
    outsideCompanyAddress: params.get("outsideAddress"),
    outsideCompanyName: params.get("outsideName"),
    route:
      routeValue === "portal" || routeValue === "outside" ? routeValue : null,
    savedAt: record.updatedAt.toISOString(),
  };

  return row;
};

const isEmptyDraft = (row: FolderDraftRow) =>
  row.route === null &&
  row.outsideCompanyName === null &&
  row.outsideCompanyAddress === null &&
  row.files.length === 0;

const reassignAdviserTx = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    adviserId: string;
    placementId: string;
    reason: string;
  }
) => {
  const placement = await readPlacementBySlug(tx, input.placementId);
  const adviserId = requireBigInt(input.adviserId, "Choose the new adviser.");

  if (
    placement.status === "completed" ||
    placement.status === "cancelled" ||
    placement.status === "terminated"
  ) {
    throw conflictError("Only an active placement moves.");
  }

  if (placement.adviserId === adviserId) {
    throw conflictError("The placement already holds this adviser.");
  }

  const adviser = await tx.user.findUnique({
    select: { id: true, name: true, role: true, status: true },
    where: { id: adviserId },
  });

  const hasScopeAssignment = await adviserHasScopeAssignment(tx, {
    adviserId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placement.enrollment?.termId ?? null,
  });

  if (
    adviser === null ||
    adviser.role !== "adviser" ||
    adviser.status !== "active" ||
    !hasScopeAssignment
  ) {
    throw validationError("Choose an adviser of this school.");
  }

  const fromAdviserId =
    placement.adviserId === null ? null : String(placement.adviserId);

  await tx.placement.update({
    data: { adviserId },
    where: { id: placement.id },
  });
  await appendAuditRow(tx, {
    action: "placement.reassign",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: { fromAdviserId, toAdviserId: String(adviserId) },
    outcome: "done",
    reason: input.reason,
    targetId: placement.slug,
    targetType: "placement",
  });

  const status: "active" | "completed" | "ended" = placementStatusToDomain(
    placement.status
  );

  return {
    adviserId: String(adviserId),
    adviserName: adviser.name,
    companyName: placement.company.registeredName,
    hours: {
      recordedMinutes: await approvedMinutesFor(tx, placement),
      targetMinutes: targetMinutesOf(placement),
    },
    id: placement.slug,
    programCode: placement.program.abbreviation,
    sectionCourseCode: placement.section?.generatedName ?? "",
    startedAt: (
      placement.officialStartDate ?? placement.confirmedAt
    ).toISOString(),
    status,
    studentName: placement.student.name,
  };
};

type WorkflowInput<K extends keyof PlacementWorkflowRepositoryContract> =
  Parameters<PlacementWorkflowRepositoryContract[K]>[0];

const saveFolderDraftTx = async (
  tx: TransactionClient,
  input: WorkflowInput<"saveFolderDraft">
) => {
  const studentId = requireBigInt(
    input.actorId,
    "The student record is missing."
  );

  const slots = [
    {
      fileKey: "companyAcceptance" as const,
      kind: "company_acceptance" as const,
    },
    {
      fileKey: "memorandum" as const,
      kind: "memorandum_of_agreement" as const,
    },
    {
      fileKey: "statementOfCoResponsibility" as const,
      kind: "statement_of_co_responsibility" as const,
    },
  ];

  const files = await Promise.all(
    slots.flatMap((slot) => {
      const slug = input.files[slot.fileKey];

      if (slug === null) {
        return [];
      }

      return [
        requireOwnedCleanFile(tx, { slug, uploaderId: studentId }).then(
          (file) => ({ file, kind: slot.kind })
        ),
      ];
    })
  );

  const found = await folderDraftsFor(tx, studentId);

  if (found === null) {
    throw conflictError("The student holds no placement for the folder draft.");
  }

  const requirement = await ensureRequirement(tx, {
    createdById: studentId,
    name: "Clearance folder",
    placement: found.placement,
    slug: clearanceRequirementSlug(found.placement.slug),
    stage: "pre_deployment",
    termId: found.placement.enrollment?.termId ?? null,
  });

  let { submission } = found;

  if (
    submission !== null &&
    (submission.status === "approved" ||
      submission.status === "submitted" ||
      submission.status === "under_review")
  ) {
    throw conflictError("The folder waits for the adviser check.");
  }

  submission ??= await tx.documentSubmission.create({
    data: {
      placementId: found.placement.id,
      requirementId: requirement.id,
      slug: randomUUID(),
      status: "pending_submission",
      studentId,
    },
    select: submissionSelect,
  });

  const groups = revisionGroupsOf(submission.documentSubmissionVersions);

  const maxRevision = groups.at(-1)?.revision ?? 0;

  const isDraftOnly = submission.status === "pending_submission";
  const revision = isDraftOnly ? Math.max(1, maxRevision) : maxRevision + 1;

  if (isDraftOnly) {
    const staleIds = submission.documentSubmissionVersions
      .filter(
        (version) => revisionOfNotes(version.submissionNotes) === revision
      )
      .map((version) => version.id);

    if (staleIds.length > 0) {
      await tx.documentSubmissionVersion.deleteMany({
        where: { id: { in: staleIds } },
      });
    }
  }

  await appendVersions(tx, {
    files: files.map((row) => ({ fileId: row.file.id, kind: row.kind })),
    notes: {
      outsideCompanyAddress: input.outsideCompanyAddress,
      outsideCompanyName: input.outsideCompanyName,
      revision,
      route: input.route,
    },
    submissionId: submission.id,
    uploadedById: studentId,
  });

  return draftRowOf(await readSubmission(tx, submission.slug));
};

const listClearancesFor = async (
  client: TransactionClient,
  input: WorkflowInput<"listClearances">
) => {
  const actorId = actorBigInt(input.actor);
  const placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser" && actorId !== null) {
    placementWhere.adviserId = actorId;
  } else if (input.actor.role === "student" && actorId !== null) {
    placementWhere.studentId = actorId;
  }

  const where: Prisma.DocumentSubmissionWhereInput = {
    placement: placementWhere,
    requirement: { slug: { startsWith: "clearance-folder" } },
  };

  if (input.status === "cleared") {
    where.status = "approved";
  } else if (input.status === "pending") {
    where.status = {
      in: [
        "pending_submission",
        "submitted",
        "under_review",
        "needs_revision",
        "rejected",
      ],
    };
  } else if (input.status === "cancelled") {
    where.status = { in: [] };
  }

  const records = await client.documentSubmission.findMany({
    orderBy: { createdAt: "desc" },
    select: submissionSelect,
    where,
  });

  return records.map(toClearanceRow);
};

export const createPrismaPlacementWorkflowRepository = (db: Database) =>
  ({
    decideClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the folder check."),
        try: async () =>
          await db.$transaction(
            async (tx) => await decideClearanceTx(tx, input)
          ),
      }),

    reassignAdviser: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not reassign the adviser."),
        try: async () =>
          await db.$transaction(
            async (tx) => await reassignAdviserTx(tx, input)
          ),
      }),

    requestClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the folder."),
        try: async () =>
          await db.$transaction(
            async (tx) => await requestClearanceTx(tx, input)
          ),
      }),

    deleteFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not remove the draft."),
        try: async () => {
          const studentId = requireBigInt(
            input.actorId,
            "The student record is missing."
          );

          const found = await folderDraftsFor(db, studentId);

          if (found === null || found.submission === null) {
            return { removed: false };
          }

          if (found.submission.status !== "pending_submission") {
            return { removed: false };
          }

          await db.documentSubmission.delete({
            where: { id: found.submission.id },
          });

          return { removed: true };
        },
      }),

    readFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the draft."),
        try: async () => {
          const studentId = requireBigInt(
            input.actorId,
            "The student record is missing."
          );

          const found = await folderDraftsFor(db, studentId);

          if (found === null || found.submission === null) {
            return null;
          }

          if (found.submission.status === "approved") {
            return null;
          }

          const row = draftRowOf(found.submission);

          return isEmptyDraft(row) ? null : row;
        },
      }),

    saveFolderDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the draft."),
        try: async () =>
          await db.$transaction(
            async (tx) => await saveFolderDraftTx(tx, input)
          ),
      }),

    listClearances: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the folders."),
        try: async () => await listClearancesFor(db, input),
      }),
  }) satisfies PlacementWorkflowRepositoryContract;
