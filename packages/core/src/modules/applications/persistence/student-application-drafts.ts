import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { ApplicationDraftInput } from "@core/modules/applications/application/ports/application-submission-port";
import type { StudentApplicationDraft } from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { Option, Result, Schema } from "effect";

import { applicationDraftRecordSchema } from "./application-row-schemas";
import type { TransactionClient } from "./student-shared";
import { ongoingApplicationStatuses, slugOrIdWhere } from "./student-shared";

const endorsementSettingKey = "applications.endorsement_required";

export const endorsementRequiredFor = async (client: TransactionClient) => {
  const setting = await client.orm.public.SystemSetting.select("settingValue")
    .where({ settingKey: endorsementSettingKey })
    .first();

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

const draftFragment = (client: TransactionClient) =>
  client.orm.public.ApplicationDraft.fragment((draft) =>
    draft
      .select(
        "branchId",
        "coverNote",
        "createdAt",
        "endorsementFileId",
        "id",
        "postingId",
        "requirementFiles",
        "resumeFileId",
        "step",
        "studentId",
        "updatedAt"
      )
      .include("branch", (branch) =>
        branch
          .select("id")
          .include("location", (location) => location.select("address"))
      )
      .include("endorsementFile", (file) => file.select("slug"))
      .include("posting", (posting) =>
        posting
          .select("location", "positionTitle", "slug")
          .include("company", (company) => company.select("registeredName"))
      )
      .include("resumeFile", (file) => file.select("slug"))
  );

const toDraft = (record: unknown) =>
  Result.map(
    Schema.decodeUnknownResult(applicationDraftRecordSchema)(record),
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
  const posting = await client.orm.public.Posting.select(
    "description",
    "id",
    "location",
    "positionTitle",
    "slug"
  )
    .include("branches", (branch) =>
      branch
        .select(
          "targetReachedAt",
          "keptOpenAt",
          "closedAt",
          "id",
          "target",
          "closeReason"
        )
        .include("location", (location) => location.select("address"))
    )
    .include("company", (company) => company.select("registeredName", "slug"))
    .where(slugOrIdWhere(postingRef))
    .first();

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

  const file = await input.client.orm.public.File.select("id", "slug")
    .where(slugOrIdWhere(ref))
    .where({ uploadedById: input.studentId })
    .first();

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
    resolved
      .filter((entry) => entry !== null)
      .map(([key, slug]) => [key, slug] as const)
  );
};

export const loadStudentApplicationDraft = async (
  client: TransactionClient,
  input: { postingId: string; studentId: bigint }
) => {
  const postingId = toBigIntId(input.postingId);

  const resolvedPosting =
    postingId === null
      ? await client.orm.public.Posting.select("id")
          .where(slugOrIdWhere(input.postingId))
          .first()
      : { id: postingId };

  if (resolvedPosting === null) {
    return Result.succeed(null);
  }

  const record = await client.orm.public.ApplicationDraft.with(
    draftFragment(client)
  )
    .where({
      postingId: resolvedPosting.id,
      studentId: input.studentId,
    })
    .first();

  return record === null ? Result.succeed(null) : toDraft(record);
};

export const listStudentApplicationDraftsFor = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = requireStudentId(actor);

  const records = await client.orm.public.ApplicationDraft.with(
    draftFragment(client)
  )
    .where({ studentId })
    .orderBy((x) => x.updatedAt.desc())
    .all();

  return Result.all(records.map(toDraft));
};

export const countStudentApplicationDraftsFor = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = requireStudentId(actor);

  const result = await client.orm.public.ApplicationDraft.where({
    studentId,
  }).aggregate((aggregate) => ({ total: aggregate.count() }));

  return result.total;
};

export const listStudentApplicationDraftsPageFor = async (
  client: TransactionClient,
  input: {
    actor: Actor;
    page: number;
    size: number;
  }
) => {
  const studentId = requireStudentId(input.actor);
  const size = Math.max(1, Math.trunc(input.size));
  const total = await countStudentApplicationDraftsFor(client, input.actor);
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.trunc(input.page)), pageCount);

  const records = await client.orm.public.ApplicationDraft.with(
    draftFragment(client)
  )
    .where({ studentId })
    .orderBy([(x) => x.updatedAt.desc(), (x) => x.id.desc()])
    .offset((page - 1) * size)
    .limit(size)
    .all();

  return Result.map(Result.all(records.map(toDraft)), (items) => ({
    items,
    page,
    pageCount,
    size,
    total,
  }));
};

export const saveStudentApplicationDraftFor = async (
  client: TransactionClient,
  input: ApplicationDraftInput
) => {
  const studentId = requireStudentId(input.actor);

  await client.orm.public.User.where({ id: studentId }).forUpdate().first();

  const posting = await resolvePostingForDraft(client, input.postingId);

  const existingApplication = await client.orm.public.Application.select("id")
    .where({ postingId: posting.id, studentId })
    .where((x) => x.status.in([...ongoingApplicationStatuses]))
    .first();

  if (existingApplication !== null) {
    await client.orm.public.ApplicationDraft.where({
      postingId: posting.id,
      studentId,
    }).deleteAndCount();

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

  const requirementRows = await client.orm.public.Requirement.select("slug")
    .where({ isCurrent: true, stage: "pre_deployment", status: "active" })
    .all();

  const knownRequirementKeys = requirementRows.map((row) => row.slug);

  const requirementFiles = await resolveRequirementFiles({
    client,
    files: input.requirementFiles,
    knownKeys: knownRequirementKeys,
    studentId,
  });

  const coverNote = input.coverNote ?? "";
  const step = input.step ?? 1;

  const record = await client.orm.public.ApplicationDraft.with(
    draftFragment(client)
  ).upsert({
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
    update: {
      branchId: branch?.id ?? null,
      coverNote,
      endorsementFileId: endorsementFile?.id ?? null,
      requirementFiles,
      resumeFileId: resumeFile?.id ?? null,
      step,
    },
    conflictOn: ["postingId", "studentId"],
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

  await client.orm.public.ApplicationDraft.where({
    postingId: posting.id,
    studentId,
  }).deleteAndCount();
};
