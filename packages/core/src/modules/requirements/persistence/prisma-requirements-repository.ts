import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import { maxFileBytes } from "@core/modules/documents/documents.public";
import { clearanceEvidenceKinds } from "@core/modules/placements/placements.public";
import type { ClearanceEvidenceKind } from "@core/modules/placements/placements.public";
import type {
  DiscardUploadRecordInput,
  DiscardUploadRecordResult,
  FolderClearanceState,
  FolderDraftFileRow,
  FolderDraftRow,
  RemoveRequirementDraftRecordInput,
  RemoveRequirementDraftRecordResult,
  RequirementsRepositoryContract,
  SaveRequirementDraftRecordInput,
  SaveRequirementDraftRecordResult,
  SubmitRequirementFolderRecordInput,
  SubmitRequirementFolderRecordResult,
  SubmitRequirementRecordInput,
  SubmitRequirementRecordResult,
} from "@core/modules/requirements/application/ports/requirements-repository";
import {
  requirementFileProblem,
  requirementFormatProfile,
  requirementStageOf,
  type RequirementFacts,
  type RequirementSubmissionFacts,
  type RequirementTemplateFileFact,
  type RequirementUploadFileFact,
  type StudentRequirementsFacts,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import {
  AppError,
  conflictError,
  databaseError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const failWith = (failure: AppError) =>
  new Error(failure.message, { cause: failure });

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

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

const internalRequirementPrefixes = [
  "clearance-folder-",
  "narrative-report-",
] as const;

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

const dateKeyOf = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

const requireActorId = (actorId: string) => {
  const parsed = toBigIntId(actorId);

  if (parsed === null) {
    throw failWith(validationError("The student record was not found."));
  }

  return parsed;
};

const enrollmentSelect = {
  id: true,
  programId: true,
  sectionId: true,
  termId: true,
  yearLevel: true,
  program: { select: { abbreviation: true } },
  section: { select: { generatedName: true } },
  term: { select: { name: true } },
} as const;

const placementSelect = {
  carryOverMinutes: true,
  company: { select: { registeredName: true } },
  enrollment: { select: enrollmentSelect },
  id: true,
  requiredHoursSnapshot: true,
  slug: true,
  status: true,
} as const;

const requirementSelect = {
  allowedFileFormats: true,
  deadline: true,
  documentSubmissions: {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    select: {
      approvedVersionId: true,
      createdAt: true,
      documentSubmissionVersions: {
        orderBy: { versionNo: "asc" as const },
        select: {
          createdAt: true,
          file: {
            select: {
              originalFilename: true,
              sizeBytes: true,
              slug: true,
            },
          },
          id: true,
          isCurrent: true,
          submissionNotes: true,
          versionNo: true,
        },
      },
      id: true,
      reviewFeedback: true,
      reviewedAt: true,
      reviewedBy: { select: { name: true } },
      slug: true,
      status: true,
      submittedAt: true,
    },
  },
  id: true,
  instructions: true,
  isRequired: true,
  name: true,
  requirementTemplates: {
    orderBy: { versionNo: "asc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
        },
      },
      versionNo: true,
    },
  },
  scopeProgram: { select: { abbreviation: true, name: true } },
  scopeProgramId: true,
  scopeSection: { select: { generatedName: true } },
  scopeSectionId: true,
  scopeTerm: { select: { code: true, name: true } },
  scopeTermId: true,
  scopeYearLevel: true,
  slug: true,
  stage: true,
} as const;

const submissionDetailSelect = {
  approvedVersionId: true,
  documentSubmissionVersions: {
    orderBy: { versionNo: "desc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          mimeType: true,
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      isCurrent: true,
      versionNo: true,
    },
  },
  id: true,
  reviewFeedback: true,
  reviewedAt: true,
  slug: true,
  status: true,
  submittedAt: true,
} as const;

const findLatestEnrollment = async (db: Database, studentId: bigint) =>
  (await db.enrollment.findFirst({
    orderBy: [{ enrolledAt: "desc" }, { id: "desc" }],
    select: enrollmentSelect,
    where: { status: "enrolled", studentId },
  })) ??
  (await db.enrollment.findFirst({
    orderBy: [{ enrolledAt: "desc" }, { id: "desc" }],
    select: enrollmentSelect,
    where: { studentId },
  }));

const findCurrentPlacement = async (db: Database, studentId: bigint) =>
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  })) ??
  (await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { status: { in: [...terminalStatuses] }, studentId },
  }));

const requirementsWhereFor = (
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
): Prisma.RequirementWhereInput => ({
  AND: [
    { isCurrent: true, status: "active" },
    {
      NOT: {
        OR: internalRequirementPrefixes.map((prefix) => ({
          slug: { startsWith: prefix },
        })),
      },
    },
    { OR: [{ scopeTermId: null }, { scopeTermId: enrollment.termId }] },
    {
      OR: [
        { scopeProgramId: null },
        { scopeProgramId: enrollment.programId },
      ],
    },
    {
      OR: [
        { scopeYearLevel: null },
        { scopeYearLevel: enrollment.yearLevel },
      ],
    },
    enrollment.sectionId === null
      ? { scopeSectionId: null }
      : {
          OR: [
            { scopeSectionId: null },
            { scopeSectionId: enrollment.sectionId },
          ],
        },
  ],
});

const readStudentRequirements = async (
  db: Database,
  input: { userId: string }
): Promise<StudentRequirementsFacts> => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return { enrollment: null, placement: null, requirements: [] };
  }

  const placement = await findCurrentPlacement(db, studentId);
  const enrollmentRecord =
    placement?.enrollment ?? (await findLatestEnrollment(db, studentId));

  if (enrollmentRecord === null) {
    return {
      enrollment: null,
      placement:
        placement === null
          ? null
          : {
              approvedMinutes: 0,
              carryOverMinutes: placement.carryOverMinutes,
              companyName: placement.company.registeredName,
              id: String(placement.id),
              requiredHoursSnapshot: placement.requiredHoursSnapshot,
              slug: placement.slug,
              status: placement.status,
            },
      requirements: [],
    };
  }

  const scopeParts = [
    enrollmentRecord.program.abbreviation,
    enrollmentRecord.section?.generatedName ?? "",
    enrollmentRecord.term.name,
  ].filter((part) => part.trim().length > 0);

  const enrollment = {
    id: String(enrollmentRecord.id),
    programId: String(enrollmentRecord.programId),
    scopeLabel: scopeParts.join(" · "),
    sectionId:
      enrollmentRecord.sectionId === null
        ? null
        : String(enrollmentRecord.sectionId),
    termId: String(enrollmentRecord.termId),
    yearLevel: enrollmentRecord.yearLevel,
  };

  const approvedMinutes =
    placement === null
      ? 0
      : ((await db.timeRecord.aggregate({
          _sum: { renderedMinutes: true },
          where: { placementId: placement.id, status: "approved" },
        }))._sum.renderedMinutes ?? 0);

  const placementFacts =
    placement === null
      ? null
      : {
          approvedMinutes,
          carryOverMinutes: placement.carryOverMinutes,
          companyName: placement.company.registeredName,
          id: String(placement.id),
          requiredHoursSnapshot: placement.requiredHoursSnapshot,
          slug: placement.slug,
          status: placement.status,
        };

  const records = await db.requirement.findMany({
    orderBy: { id: "asc" },
    select: {
      ...requirementSelect,
      documentSubmissions: {
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        select: requirementSelect.documentSubmissions.select,
        where: {
          placementId: placement?.id ?? BigInt(-1),
          studentId,
        },
      },
    },
    where: requirementsWhereFor(enrollmentRecord),
  });

  const requirements: RequirementFacts[] = records.map((record) => {
    const hasScope =
      record.scopeTermId !== null ||
      record.scopeProgramId !== null ||
      record.scopeYearLevel !== null ||
      record.scopeSectionId !== null;

    return {
      allowedFileFormats: record.allowedFileFormats,
      deadline: dateKeyOf(record.deadline),
      id: String(record.id),
      instructions: record.instructions,
      isRequired: record.isRequired,
      name: record.name,
      scope: hasScope
        ? {
            programAbbreviation: record.scopeProgram?.abbreviation ?? null,
            programName: record.scopeProgram?.name ?? null,
            sectionName: record.scopeSection?.generatedName ?? null,
            termName:
              record.scopeTerm?.name ?? record.scopeTerm?.code ?? null,
            yearLevel: record.scopeYearLevel,
          }
        : null,
      slug: record.slug,
      stage: requirementStageOf(record.stage),
      submissions: record.documentSubmissions.map(
        (submission): RequirementSubmissionFacts => ({
          approvedVersionId:
            submission.approvedVersionId === null
              ? null
              : String(submission.approvedVersionId),
          createdAt: submission.createdAt.toISOString(),
          id: String(submission.id),
          reviewFeedback: submission.reviewFeedback,
          reviewedAt: isoOf(submission.reviewedAt),
          reviewerName: submission.reviewedBy?.name ?? null,
          slug: submission.slug,
          status: submission.status,
          submittedAt: isoOf(submission.submittedAt),
          versions: submission.documentSubmissionVersions.map((version) => ({
            createdAt: version.createdAt.toISOString(),
            documentId: version.file.slug,
            fileName: version.file.originalFilename,
            id: String(version.id),
            isCurrent: version.isCurrent,
            notes: version.submissionNotes,
            sizeBytes: Number(version.file.sizeBytes),
            versionNo: version.versionNo,
          })),
        })
      ),
      templates: record.requirementTemplates.map((template) => ({
        documentId: template.file.slug,
        fileName: template.file.originalFilename,
        publishedAt: template.createdAt.toISOString(),
        scanStatus: template.file.scanStatus,
        sizeBytes: Number(template.file.sizeBytes),
        versionNo: template.versionNo,
      })),
    };
  });

  return { enrollment, placement: placementFacts, requirements };
};

const resolvePlacement = async (
  tx: TransactionClient,
  input: { placementSlug: string; studentId: bigint }
) => {
  const placement = await tx.placement.findFirst({
    select: { id: true, slug: true },
    where: { slug: input.placementSlug, studentId: input.studentId },
  });

  if (placement === null) {
    throw failWith(notFoundError("Placement not found."));
  }

  return placement;
};

const resolveRequirement = async (
  tx: TransactionClient,
  requirementSlug: string
) => {
  const requirement = await tx.requirement.findFirst({
    select: {
      allowedFileFormats: true,
      id: true,
      name: true,
      slug: true,
    },
    where: { isCurrent: true, slug: requirementSlug, status: "active" },
  });

  if (requirement === null) {
    throw failWith(notFoundError("Requirement not found."));
  }

  return requirement;
};

const findLatestSubmission = async (
  tx: TransactionClient,
  input: { placementId: bigint; requirementId: bigint; studentId: bigint }
) =>
  await tx.documentSubmission.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: submissionDetailSelect,
    where: input,
  });

const saveDraftTx = async (
  tx: TransactionClient,
  input: SaveRequirementDraftRecordInput
): Promise<SaveRequirementDraftRecordResult> => {
  const actorId = requireActorId(input.actorId);
  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });
  const requirement = await resolveRequirement(tx, input.requirementSlug);
  const file = await tx.file.findUnique({
    select: {
      id: true,
      originalFilename: true,
      scanStatus: true,
      slug: true,
      uploadedById: true,
    },
    where: { slug: input.fileSlug },
  });

  if (file === null || file.uploadedById !== actorId) {
    throw failWith(validationError("Choose your uploaded file again."));
  }

  if (file.scanStatus === "infected") {
    throw failWith(
      validationError("The file failed the safety scan. Upload another file.")
    );
  }

  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  let submissionId: bigint;
  let submissionSlug: string;
  let previousStatus: string | null;
  let versionNo: number;

  if (existing === null) {
    const created = await tx.documentSubmission.create({
      data: {
        createdAt: input.now,
        placementId: placement.id,
        requirementId: requirement.id,
        slug: randomUUID(),
        status: "pending_submission",
        studentId: actorId,
        updatedAt: input.now,
      },
      select: { id: true, slug: true },
    });

    submissionId = created.id;
    submissionSlug = created.slug;
    previousStatus = null;
    versionNo = 1;
  } else {
    if (existing.status === "superseded") {
      throw failWith(conflictError("This requirement was superseded."));
    }

    if (existing.status === "waived") {
      throw failWith(conflictError("This requirement was waived."));
    }

    if (
      existing.status !== "pending_submission" &&
      existing.status !== "needs_revision"
    ) {
      throw failWith(
        conflictError("This requirement is not open for a new file.")
      );
    }

    submissionId = existing.id;
    submissionSlug = existing.slug;
    previousStatus = existing.status;
    versionNo = (existing.documentSubmissionVersions[0]?.versionNo ?? 0) + 1;

    await tx.documentSubmissionVersion.updateMany({
      data: { isCurrent: false },
      where: { submissionId },
    });
    await tx.documentSubmission.update({
      data: {
        status:
          existing.status === "needs_revision"
            ? "needs_revision"
            : "pending_submission",
        updatedAt: input.now,
      },
      where: { id: submissionId },
    });
  }

  await tx.documentSubmissionVersion.create({
    data: {
      createdAt: input.now,
      fileId: file.id,
      isCurrent: true,
      slug: randomUUID(),
      submissionId,
      submissionNotes: input.notes,
      uploadedById: actorId,
      versionNo,
    },
  });

  await appendAuditRow(tx, {
    action: "requirement.draft_save",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      documentId: file.slug,
      fileName: file.originalFilename,
      previousStatus,
      requirementSlug: requirement.slug,
      versionNo,
    },
    outcome: "done",
    targetId: submissionSlug,
    targetType: "document_submission",
  });

  return {
    fileName: file.originalFilename,
    submissionSlug,
    versionNo,
  };
};

const submitRequirementTx = async (
  tx: TransactionClient,
  input: SubmitRequirementRecordInput
): Promise<SubmitRequirementRecordResult> => {
  const actorId = requireActorId(input.actorId);
  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });
  const requirement = await resolveRequirement(tx, input.requirementSlug);
  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  if (existing === null) {
    throw failWith(
      validationError("Upload a file before you submit this requirement.")
    );
  }

  const latestVersion = existing.documentSubmissionVersions[0];

  if (latestVersion === undefined) {
    throw failWith(
      validationError("Upload a file before you submit this requirement.")
    );
  }

  if (existing.status === "superseded") {
    throw failWith(conflictError("This requirement was superseded."));
  }

  if (existing.status === "waived") {
    throw failWith(conflictError("This requirement was waived."));
  }

  if (
    existing.status !== "pending_submission" &&
    existing.status !== "needs_revision"
  ) {
    throw failWith(
      conflictError("Only a draft or returned requirement can be submitted.")
    );
  }

  if (
    existing.status === "needs_revision" &&
    existing.reviewedAt !== null &&
    latestVersion.createdAt.getTime() <= existing.reviewedAt.getTime()
  ) {
    throw failWith(
      validationError(
        "Upload the corrected file before you submit the revision."
      )
    );
  }

  const profile = requirementFormatProfile(requirement.allowedFileFormats);
  const fileProblem = requirementFileProblem({
    acceptedMimeTypes: profile.acceptedMimeTypes,
    allowedFormatsLabel: profile.allowedFormatsLabel,
    maxBytes: maxFileBytes,
    mimeType: latestVersion.file.mimeType,
    mode: "submit",
    scanStatus: latestVersion.file.scanStatus,
    sizeBytes: Number(latestVersion.file.sizeBytes),
  });

  if (fileProblem !== null) {
    throw failWith(validationError(fileProblem));
  }

  const updated = await tx.documentSubmission.updateMany({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt: input.now,
      updatedAt: input.now,
    },
    where: { id: existing.id, status: existing.status },
  });

  if (updated.count !== 1) {
    throw failWith(
      conflictError(
        "This requirement was already submitted. Reload the page to see the current status."
      )
    );
  }

  await appendAuditRow(tx, {
    action: "requirement.submit",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      folder: false,
      previousFeedback: existing.reviewFeedback,
      previousStatus: existing.status,
      requirementSlug: requirement.slug,
      versionNo: latestVersion.versionNo,
    },
    outcome: "done",
    targetId: existing.slug,
    targetType: "document_submission",
  });

  return {
    fileName: latestVersion.file.originalFilename,
    submissionSlug: existing.slug,
    versionNo: latestVersion.versionNo,
  };
};

const submitFolderTx = async (
  tx: TransactionClient,
  input: SubmitRequirementFolderRecordInput
): Promise<SubmitRequirementFolderRecordResult> => {
  const actorId = requireActorId(input.actorId);
  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });
  const submitted: SubmitRequirementFolderRecordResult["submitted"] = [];

  for (const item of input.items) {
    const requirement = await resolveRequirement(tx, item.requirementSlug);
    const existing = await findLatestSubmission(tx, {
      placementId: placement.id,
      requirementId: requirement.id,
      studentId: actorId,
    });

    if (existing === null) {
      throw failWith(
        validationError(
          `Submit the draft for ${item.label} before submitting the folder.`
        )
      );
    }

    if (
      existing.status !== "pending_submission" &&
      existing.status !== "needs_revision"
    ) {
      if (existing.status === "superseded") {
        throw failWith(conflictError(`${item.label} was superseded.`));
      }

      if (existing.status === "waived") {
        throw failWith(conflictError(`${item.label} was waived.`));
      }

      if (
        existing.status === "submitted" ||
        existing.status === "under_review" ||
        existing.status === "approved"
      ) {
        throw failWith(
          conflictError(
            "The initial folder was already submitted. Reload the page to see the current status."
          )
        );
      }

      throw failWith(
        validationError(
          `Submit the draft for ${item.label} before submitting the folder.`
        )
      );
    }

    const latestVersion = existing.documentSubmissionVersions[0];

    if (latestVersion === undefined) {
      throw failWith(
        validationError(
          `Upload a file for ${item.label} before submitting the folder.`
        )
      );
    }

    if (
      existing.status === "needs_revision" &&
      existing.reviewedAt !== null &&
      latestVersion.createdAt.getTime() <= existing.reviewedAt.getTime()
    ) {
      throw failWith(
        validationError(
          `Upload the corrected file for ${item.label} before you submit the revision.`
        )
      );
    }

    const profile = requirementFormatProfile(requirement.allowedFileFormats);
    const fileProblem = requirementFileProblem({
      acceptedMimeTypes: profile.acceptedMimeTypes,
      allowedFormatsLabel: profile.allowedFormatsLabel,
      maxBytes: maxFileBytes,
      mimeType: latestVersion.file.mimeType,
      mode: "submit",
      scanStatus: latestVersion.file.scanStatus,
      sizeBytes: Number(latestVersion.file.sizeBytes),
    });

    if (fileProblem !== null) {
      throw failWith(validationError(`${item.label}: ${fileProblem}`));
    }

    const updated = await tx.documentSubmission.updateMany({
      data: {
        reviewFeedback: null,
        reviewedAt: null,
        reviewedById: null,
        status: "submitted",
        submittedAt: input.now,
        updatedAt: input.now,
      },
      where: { id: existing.id, status: existing.status },
    });

    if (updated.count !== 1) {
      throw failWith(
        conflictError(
          "The initial folder was already submitted. Reload the page to see the current status."
        )
      );
    }

    await appendAuditRow(tx, {
      action: "requirement.submit",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        folder: true,
        previousFeedback: existing.reviewFeedback,
        previousStatus: existing.status,
        requirementSlug: requirement.slug,
        versionNo: latestVersion.versionNo,
      },
      outcome: "done",
      targetId: existing.slug,
      targetType: "document_submission",
    });

    submitted.push({
      label: item.label,
      requirementSlug: requirement.slug,
      versionNo: latestVersion.versionNo,
    });
  }

  return { submitted };
};

const removeDraftTx = async (
  tx: TransactionClient,
  input: RemoveRequirementDraftRecordInput
): Promise<RemoveRequirementDraftRecordResult> => {
  const actorId = requireActorId(input.actorId);
  const placement = await resolvePlacement(tx, {
    placementSlug: input.placementSlug,
    studentId: actorId,
  });
  const requirement = await resolveRequirement(tx, input.requirementSlug);
  const existing = await findLatestSubmission(tx, {
    placementId: placement.id,
    requirementId: requirement.id,
    studentId: actorId,
  });

  if (existing === null) {
    throw failWith(conflictError("There is no draft to remove."));
  }

  if (existing.status === "superseded") {
    throw failWith(conflictError("This requirement was superseded."));
  }

  if (existing.status === "waived") {
    throw failWith(conflictError("This requirement was waived."));
  }

  const latestVersion = existing.documentSubmissionVersions[0];

  if (existing.status === "pending_submission" && existing.submittedAt === null) {
    const fileName = latestVersion?.file.originalFilename ?? "draft file";

    await tx.documentSubmissionVersion.deleteMany({
      where: { submissionId: existing.id },
    });
    await tx.documentSubmission.delete({ where: { id: existing.id } });
    await appendAuditRow(tx, {
      action: "requirement.draft_remove",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        mode: "submission",
        fileName,
        requirementSlug: requirement.slug,
      },
      outcome: "done",
      targetId: existing.slug,
      targetType: "document_submission",
    });

    return {
      fileName,
      mode: "submission",
      requirementSlug: requirement.slug,
    };
  }

  if (existing.status === "needs_revision") {
    const isReplacement =
      latestVersion !== undefined &&
      existing.documentSubmissionVersions.length > 1 &&
      (existing.reviewedAt === null ||
        latestVersion.createdAt.getTime() > existing.reviewedAt.getTime());

    if (!isReplacement || latestVersion === undefined) {
      throw failWith(
        conflictError(
          "Only the corrected file uploaded after the review can be removed."
        )
      );
    }

    await tx.documentSubmissionVersion.delete({
      where: { id: latestVersion.id },
    });

    const previous = existing.documentSubmissionVersions[1];

    if (previous !== undefined) {
      await tx.documentSubmissionVersion.update({
        data: { isCurrent: true },
        where: { id: previous.id },
      });
    }

    await tx.documentSubmission.update({
      data: { updatedAt: input.now },
      where: { id: existing.id },
    });

    await appendAuditRow(tx, {
      action: "requirement.draft_remove",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        mode: "version",
        fileName: latestVersion.file.originalFilename,
        requirementSlug: requirement.slug,
        versionNo: latestVersion.versionNo,
      },
      outcome: "done",
      targetId: existing.slug,
      targetType: "document_submission",
    });

    return {
      fileName: latestVersion.file.originalFilename,
      mode: "version",
      requirementSlug: requirement.slug,
    };
  }

  throw failWith(
    conflictError("Only a draft or a corrected replacement can be removed.")
  );
};

const discardUploadTx = async (
  tx: TransactionClient,
  input: DiscardUploadRecordInput
): Promise<DiscardUploadRecordResult> => {
  const actorId = requireActorId(input.actorId);
  const file = await tx.file.findUnique({
    select: { id: true, uploadedById: true },
    where: { slug: input.fileSlug },
  });

  if (file === null) {
    return { removed: false };
  }

  if (file.uploadedById !== actorId) {
    throw failWith(
      forbiddenError("You can only discard a file you uploaded.")
    );
  }

  const deleted = await tx.file.deleteMany({
    where: {
      id: file.id,
      accountCorrectionRequests: { none: {} },
      announcementFiles: { none: {} },
      applications: { none: {} },
      companies: { none: {} },
      companyChangeRequests: { none: {} },
      companyDocuments: { none: {} },
      documentSubmissionVersions: { none: {} },
      employerClaims: { none: {} },
      externalPlacementRequests: { none: {} },
      requirementTemplates: { none: {} },
      studentProfiles: { none: {} },
      threadMessageFiles: { none: {} },
      timeRecords: { none: {} },
      weeklyReports: { none: {} },
    },
  });

  return { removed: deleted.count === 1 };
};

const findRequirementTemplateFile = async (
  db: Database,
  input: { requirementSlug: string; versionNo: number }
): Promise<RequirementTemplateFileFact | null> => {
  const requirement = await db.requirement.findFirst({
    select: { id: true, name: true, slug: true },
    where: { isCurrent: true, slug: input.requirementSlug, status: "active" },
  });

  if (requirement === null) {
    return null;
  }

  const template = await db.requirementTemplate.findFirst({
    select: {
      file: {
        select: {
          originalFilename: true,
          scanStatus: true,
          storageKey: true,
        },
      },
      versionNo: true,
    },
    where: { requirementId: requirement.id, versionNo: input.versionNo },
  });

  if (template === null) {
    return null;
  }

  return {
    fileName: template.file.originalFilename,
    requirementName: requirement.name,
    requirementSlug: requirement.slug,
    scanStatus: template.file.scanStatus,
    storageKey: template.file.storageKey,
    versionNo: template.versionNo,
  };
};

const readUploadFile = async (
  db: Database,
  input: { fileSlug: string }
): Promise<RequirementUploadFileFact | null> => {
  const file = await db.file.findUnique({
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      uploadedById: true,
    },
    where: { slug: input.fileSlug },
  });

  if (file === null) {
    return null;
  }

  return {
    fileName: file.originalFilename,
    id: String(file.id),
    mimeType: file.mimeType,
    scanStatus: file.scanStatus,
    sizeBytes: Number(file.sizeBytes),
    slug: file.slug,
    uploadedById: String(file.uploadedById),
  };
};

const requireBigInt = (value: string, message: string) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw failWith(validationError(message));
  }

  return parsed;
};

const folderFileSelect = {
  id: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
  uploadedById: true,
} as const;

const resolveFolderFile = async (client: TransactionClient, slug: string) => {
  const file = await client.file.findUnique({
    select: folderFileSelect,
    where: { slug },
  });

  if (file === null) {
    throw failWith(validationError("Choose the file again."));
  }

  return file;
};

const requireOwnedCleanFile = async (
  client: TransactionClient,
  input: { slug: string; uploaderId: bigint }
) => {
  const file = await resolveFolderFile(client, input.slug);

  if (file.uploadedById !== input.uploaderId) {
    throw failWith(validationError("Each file must belong to you."));
  }

  if (file.scanStatus !== "clean") {
    throw failWith(conflictError("The file is not ready for review."));
  }

  return file;
};

const folderPlacementSelect = {
  enrollment: { select: { termId: true } },
  id: true,
  programId: true,
  sectionId: true,
  slug: true,
} as const;

const folderSubmissionSelect = {
  documentSubmissionVersions: {
    orderBy: { versionNo: "asc" as const },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
      id: true,
      submissionNotes: true,
      versionNo: true,
    },
  },
  id: true,
  slug: true,
  status: true,
  submittedAt: true,
  updatedAt: true,
} as const;

type FolderSubmissionRecord = Prisma.DocumentSubmissionGetPayload<{
  select: typeof folderSubmissionSelect;
}>;

type FolderVersionRecord =
  FolderSubmissionRecord["documentSubmissionVersions"][number];

const paramsOf = (notes: string | null) => new URLSearchParams(notes ?? "");

const revisionOfNotes = (notes: string | null) => {
  const parsed = Number(paramsOf(notes).get("revision"));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

const kindOf = (value: string | null) => {
  if (value === null) {
    return null;
  }

  return clearanceEvidenceKinds.find((kind) => kind === value) ?? null;
};

const evidenceOf: (versions: FolderVersionRecord[]) => FolderDraftFileRow[] = (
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

const revisionGroupsOf = (versions: FolderVersionRecord[]) => {
  const groups = new Map<number, FolderVersionRecord[]>();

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

const ensureRequirement = async (
  client: TransactionClient,
  input: {
    createdById: bigint;
    name: string;
    placement: { programId: bigint; sectionId: bigint | null };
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

const findFolderSubmissionFor = async (
  client: TransactionClient,
  input: { placementId: bigint; requirementSlug: string }
) =>
  await client.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: folderSubmissionSelect,
    where: {
      placementId: input.placementId,
      requirement: { slug: input.requirementSlug },
    },
  });

const readFolderSubmission = async (
  client: TransactionClient,
  slug: string
) => {
  const record = await client.documentSubmission.findUnique({
    select: folderSubmissionSelect,
    where: { slug },
  });

  if (record === null) {
    throw failWith(notFoundError("Submission not found."));
  }

  return record;
};

const folderDraftsFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const placement = await client.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: folderPlacementSelect,
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });

  if (placement === null) {
    return null;
  }

  const submission = await findFolderSubmissionFor(client, {
    placementId: placement.id,
    requirementSlug: clearanceRequirementSlug(placement.slug),
  });

  return { placement, submission };
};

const draftRowOf = (record: FolderSubmissionRecord) => {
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

type FolderDraftSaveInput = Parameters<
  RequirementsRepositoryContract["saveFolderDraft"]
>[0];

const saveFolderDraftTx = async (
  tx: TransactionClient,
  input: FolderDraftSaveInput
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
    throw failWith(
      conflictError("The student holds no placement for the folder draft.")
    );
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
    throw failWith(conflictError("The folder waits for the adviser check."));
  }

  submission ??= await tx.documentSubmission.create({
    data: {
      placementId: found.placement.id,
      requirementId: requirement.id,
      slug: randomUUID(),
      status: "pending_submission",
      studentId,
    },
    select: folderSubmissionSelect,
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

  return draftRowOf(await readFolderSubmission(tx, submission.slug));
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

const readFolderClearanceStateFor = async (
  db: Database,
  input: { actor: Actor }
) => {
  const actorId = toBigIntId(input.actor.userId);
  const placementWhere: Prisma.PlacementWhereInput = {};

  if (input.actor.role === "adviser" && actorId !== null) {
    placementWhere.adviserId = actorId;
  } else if (input.actor.role === "student" && actorId !== null) {
    placementWhere.studentId = actorId;
  }

  const record = await db.documentSubmission.findFirst({
    orderBy: { createdAt: "desc" },
    select: folderSubmissionSelect,
    where: {
      placement: placementWhere,
      requirement: { slug: { startsWith: "clearance-folder" } },
    },
  });

  if (record === null) {
    return null;
  }

  const groups = revisionGroupsOf(record.documentSubmissionVersions);
  const latest = groups.at(-1);
  const status = record.status === "approved" ? "cleared" : "pending";

  const state: FolderClearanceState = {
    latestDecision: clearanceDecisionForStatus(record.status),
    status,
    submittedAt:
      record.status === "pending_submission"
        ? null
        : (record.submittedAt?.toISOString() ??
          latest?.group[0]?.createdAt.toISOString() ??
          null),
  };

  return state;
};

export const createPrismaRequirementsRepository = (
  db: Database
): RequirementsRepositoryContract => ({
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
  discardUpload: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not discard the uploaded file."),
      try: async () =>
        await db.$transaction(
          async (tx) => await discardUploadTx(tx, input)
        ),
    }),
  findRequirementTemplate: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the requirement template."),
      try: async () => await findRequirementTemplateFile(db, input),
    }),
  readFolderClearanceState: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the folders."),
      try: async () => await readFolderClearanceStateFor(db, input),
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
  readStudentRequirements: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the requirements."),
      try: async () => await readStudentRequirements(db, input),
    }),
  readUploadFile: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the uploaded file."),
      try: async () => await readUploadFile(db, input),
    }),
  removeDraft: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not remove the draft."),
      try: async () =>
        await db.$transaction(
          async (tx) => await removeDraftTx(tx, input)
        ),
    }),
  saveDraft: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the draft."),
      try: async () =>
        await db.$transaction(
          async (tx) => await saveDraftTx(tx, input)
        ),
    }),
  saveFolderDraft: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the draft."),
      try: async () =>
        await db.$transaction(
          async (tx) => await saveFolderDraftTx(tx, input)
        ),
    }),
  submitFolder: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not submit the folder."),
      try: async () =>
        await db.$transaction(
          async (tx) => await submitFolderTx(tx, input)
        ),
    }),
  submitRequirement: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not submit the requirement."),
      try: async () =>
        await db.$transaction(
          async (tx) => await submitRequirementTx(tx, input)
        ),
    }),
});
