import type { Prisma } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { ApplicationDraftInput } from "@core/modules/applications/application/ports/application-submission-port";
import type { StudentApplicationDraft } from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Option, Result, Schema } from "effect";

import { applicationDraftRecordSchema } from "./application-row-schemas";
import type { TransactionClient } from "./student-shared";
import { ongoingApplicationStatuses, slugOrIdWhere } from "./student-shared";

const endorsementSettingKey = "applications.endorsement_required";

export const endorsementRequiredFor = async (client: TransactionClient) => {
  const setting = await client.systemSetting.findUnique({
    select: { settingValue: true },
    where: { settingKey: endorsementSettingKey },
  });

  if (setting === null) {
    return true;
  }

  const decoded = Schema.decodeUnknownOption(Schema.Boolean)(
    setting.settingValue
  );

  return Option.isSome(decoded) ? decoded.value : true;
};

const requireStudentId = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("student_record_scope");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("student_record_scope");
  }

  return studentId;
};

const draftSelect = {
  branch: {
    select: {
      id: true,
      location: { select: { address: true } },
    },
  },
  branchId: true,
  coverNote: true,
  createdAt: true,
  endorsementFile: { select: { slug: true } },
  endorsementFileId: true,
  id: true,
  posting: {
    select: {
      company: { select: { registeredName: true } },
      location: true,
      positionTitle: true,
      slug: true,
    },
  },
  postingId: true,
  requirementFiles: true,
  resumeFile: { select: { slug: true } },
  resumeFileId: true,
  step: true,
  studentId: true,
  updatedAt: true,
} as const;

type DraftRecord = Prisma.ApplicationDraftGetPayload<{
  select: typeof draftSelect;
}>;

const toDraft = (record: DraftRecord) =>
  Result.map(
    decodeRowResult(applicationDraftRecordSchema, record),
    (decoded) =>
      ({
        branchId: decoded.branchId === null ? null : String(decoded.branchId),
        branchName: decoded.branch?.location.address ?? null,
        companyName: decoded.posting.company.registeredName,
        coverNote: decoded.coverNote ?? "",
        endorsementDocumentId: decoded.endorsementFile?.slug ?? null,
        location: decoded.branch?.location.address ?? decoded.posting.location,
        postingSlug: decoded.posting.slug,
        postingTitle: decoded.posting.positionTitle,
        requirementFiles: decoded.requirementFiles ?? {},
        resumeDocumentId: decoded.resumeFile?.slug ?? null,
        step: decoded.step,
        updatedAt: decoded.updatedAt.toISOString(),
      }) satisfies StudentApplicationDraft
  );

const resolvePostingForDraft = async (
  client: TransactionClient,
  postingRef: string
) => {
  const posting = await client.posting.findFirst({
    select: {
      branches: {
        select: {
          targetReachedAt: true,
          keptOpenAt: true,
          closedAt: true,
          id: true,
          location: { select: { address: true } },
          target: true,
          closeReason: true,
        },
      },
      company: { select: { registeredName: true, slug: true } },
      description: true,
      id: true,
      location: true,
      positionTitle: true,
      slug: true,
    },
    where: slugOrIdWhere(postingRef),
  });

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  return posting;
};

const resolveDraftBranch = (
  posting: Awaited<ReturnType<typeof resolvePostingForDraft>>,
  rawBranchId: string | null | undefined
) => {
  const branchId = rawBranchId?.trim() ?? "";

  if (branchId.length === 0) {
    return null;
  }

  const branch = posting.branches.find((item) => String(item.id) === branchId);

  if (branch === undefined) {
    throw applicationConflictError("posting_not_open");
  }

  return branch;
};

const requireOwnedFile = async (input: {
  client: TransactionClient;
  documentRef: string | null | undefined;
  missingReason:
    | "endorsement_document_missing"
    | "requirement_document_missing"
    | "resume_document_missing";
  studentId: bigint;
}) => {
  const ref = input.documentRef?.trim() ?? "";

  if (ref.length === 0) {
    return null;
  }

  const file = await input.client.file.findFirst({
    select: { id: true, slug: true },
    where: { ...slugOrIdWhere(ref), uploadedById: input.studentId },
  });

  if (file === null) {
    throw applicationValidationError(input.missingReason);
  }

  return file;
};

const resolveRequirementFiles = async (input: {
  client: TransactionClient;
  files: Readonly<Record<string, string>> | undefined;
  knownKeys: readonly string[];
  studentId: bigint;
}) => {
  const known = new Set(input.knownKeys);

  const resolved = await Promise.all(
    Object.entries(input.files ?? {})
      .filter(([key]) => known.has(key))
      .map(async ([key, value]) => {
        const file = await requireOwnedFile({
          client: input.client,
          documentRef: value,
          missingReason: "requirement_document_missing",
          studentId: input.studentId,
        });

        return file === null ? null : ([key, file.slug] as const);
      })
  );

  return Object.fromEntries(
    resolved.filter(
      (entry): entry is readonly [string, string] => entry !== null
    )
  );
};

export const loadStudentApplicationDraft = async (
  client: TransactionClient,
  input: { postingId: string; studentId: bigint }
) => {
  const postingId = toBigIntId(input.postingId);

  const resolvedPosting =
    postingId === null
      ? await client.posting.findFirst({
          select: { id: true },
          where: slugOrIdWhere(input.postingId),
        })
      : { id: postingId };

  if (resolvedPosting === null) {
    return Result.succeed(null);
  }

  const record = await client.applicationDraft.findUnique({
    select: draftSelect,
    where: {
      studentId_postingId: {
        postingId: resolvedPosting.id,
        studentId: input.studentId,
      },
    },
  });

  return record === null ? Result.succeed(null) : toDraft(record);
};

export const listStudentApplicationDraftsFor = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = requireStudentId(actor);

  const records = await client.applicationDraft.findMany({
    orderBy: { updatedAt: "desc" },
    select: draftSelect,
    where: { studentId },
  });

  return Result.all(records.map(toDraft));
};

export const saveStudentApplicationDraftFor = async (
  client: TransactionClient,
  input: ApplicationDraftInput
) => {
  const studentId = requireStudentId(input.actor);

  await client.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

  const posting = await resolvePostingForDraft(client, input.postingId);

  const existingApplication = await client.application.findFirst({
    select: { id: true },
    where: {
      postingId: posting.id,
      status: { in: ongoingApplicationStatuses },
      studentId,
    },
  });

  if (existingApplication !== null) {
    await client.applicationDraft.deleteMany({
      where: { postingId: posting.id, studentId },
    });

    throw applicationConflictError("application_already_open");
  }

  const branch = resolveDraftBranch(posting, input.branchId);

  const resumeFile = await requireOwnedFile({
    client,
    documentRef: input.resumeDocumentId,
    missingReason: "resume_document_missing",
    studentId,
  });

  const endorsementFile = await requireOwnedFile({
    client,
    documentRef: input.endorsementDocumentId,
    missingReason: "endorsement_document_missing",
    studentId,
  });

  const requirementRows = await client.requirement.findMany({
    select: { slug: true },
    where: { isCurrent: true, stage: "pre_deployment", status: "active" },
  });

  const knownRequirementKeys = requirementRows.map((row) => row.slug);

  const requirementFiles = await resolveRequirementFiles({
    client,
    files: input.requirementFiles,
    knownKeys: knownRequirementKeys,
    studentId,
  });

  const coverNote = input.coverNote ?? "";
  const step = input.step ?? 1;

  const record = await client.applicationDraft.upsert({
    create: {
      branchId: branch?.id ?? null,
      coverNote,
      endorsementFileId: endorsementFile?.id ?? null,
      postingId: posting.id,
      requirementFiles,
      resumeFileId: resumeFile?.id ?? null,
      step,
      studentId,
    },
    select: draftSelect,
    update: {
      branchId: branch?.id ?? null,
      coverNote,
      endorsementFileId: endorsementFile?.id ?? null,
      requirementFiles,
      resumeFileId: resumeFile?.id ?? null,
      step,
    },
    where: {
      studentId_postingId: { postingId: posting.id, studentId },
    },
  });

  const decoded = toDraft(record);

  if (Result.isFailure(decoded)) {
    throw applicationValidationError("student_record_missing");
  }

  return decoded.success;
};

export const discardStudentApplicationDraftFor = async (
  client: TransactionClient,
  input: { actor: Actor; postingId: string }
) => {
  const studentId = requireStudentId(input.actor);
  const posting = await resolvePostingForDraft(client, input.postingId);

  await client.applicationDraft.deleteMany({
    where: { postingId: posting.id, studentId },
  });
};
