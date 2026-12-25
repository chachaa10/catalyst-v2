import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  StudentInterviewSummary,
  StudentOfferRow,
} from "@core/modules/applications/domain/application";
import {
  notApplicableReapplyStateFor,
  philippineDeadlineEndMs,
  postingOpenProblemFor,
  reapplyAvailabilityOutcomeFor,
  reapplyEligibilityOutcomeFor,
} from "@core/modules/applications/domain/application-rules";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { Schema } from "effect";
import { Result } from "effect";

import {
  buildInterviewSummary,
  sortStudentOfferRows,
  studentApplicationDetailFor,
  toApplicationDocumentResponse,
  toOfferRow,
  toStudentApplicationListItem,
  toStudentApplyContext,
  toStudentOfferDetail,
} from "./application-row-mappers";
import type { AuditWithActor } from "./application-row-mappers";
import type {
  enrollmentRecordSchema,
  placementSummarySchema,
} from "./application-row-schemas";
import {
  applicationDocumentFileRowSchema,
  auditNewValuesRowSchema,
  auditWithActorSchema,
  studentApplicationDocumentRowSchema,
  studentApplicationRecordSchema,
  studentDocumentFileRowSchema,
  studentOfferRecordSchema,
  studentPostingRecordSchema,
  uploadAuditRowSchema,
} from "./application-row-schemas";
import { metadataOf, nestedRecord, stringField } from "./application-values";
import { buildOfferPreview } from "./student-offer-actions";
import {
  activeEnrollmentFor,
  freeSlotsForPosting,
  latestEnrollmentFor,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  slugOrIdWhere,
  studentApplicationSelect,
  studentOfferWithPostingSelect,
  studentPostingSelect,
} from "./student-shared";
import type {
  StudentApplicationRecord,
  StudentOfferRecord,
  StudentPostingRecord,
  TransactionClient,
} from "./student-shared";

const studentIdOf = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("student_record_scope");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("student_record_scope");
  }

  return studentId;
};

const auditSelect = {
  action: true,
  actor: { select: { name: true } },
  actorId: true,
  actorRole: true,
  createdAt: true,
  entitySlug: true,
  id: true,
  newValues: true,
  reason: true,
} as const;

const listUploadAuditTypes = async (
  client: TransactionClient,
  files: { id: bigint; slug: string }[]
) => {
  if (files.length === 0) {
    return Result.succeed(new Map<string, string>());
  }

  const audits = await client.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { entityId: true, entitySlug: true, newValues: true },
    where: {
      action: "document.upload",
      entityType: "file",
      OR: [
        { entityId: { in: files.map((file) => file.id) } },
        { entitySlug: { in: files.map((file) => file.slug) } },
      ],
    },
  });

  const byId = new Map(files.map((file) => [String(file.id), file.slug]));
  const types = new Map<string, string>();

  for (const auditInput of audits) {
    const decoded = decodeRowResult(uploadAuditRowSchema, auditInput);

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    const audit = decoded.success;

    const slug =
      audit.entitySlug ??
      (audit.entityId === null
        ? null
        : (byId.get(String(audit.entityId)) ?? null));

    const type = stringField(metadataOf(audit.newValues), "type");

    if (slug !== null && type !== null) {
      types.set(slug, type);
    }
  }

  return Result.succeed(types);
};

export const loadStudentDocuments = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);

  const profile = await client.studentProfile.findUnique({
    select: { resumeFileId: true },
    where: { userId: studentId },
  });

  const fileRows = await client.file.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      uploadedById: true,
    },
    where: { uploadedById: studentId },
  });

  const decodedFiles = Result.all(
    fileRows.map((row) => decodeRowResult(studentDocumentFileRowSchema, row))
  );

  if (Result.isFailure(decodedFiles)) {
    return Result.fail(decodedFiles.failure);
  }

  const files = decodedFiles.success;

  const decodedTypes = await listUploadAuditTypes(client, files);

  if (Result.isFailure(decodedTypes)) {
    return Result.fail(decodedTypes.failure);
  }

  const types = decodedTypes.success;
  const usable = files.filter((file) => file.scanStatus !== "infected");
  const profileResumeId = profile?.resumeFileId ?? null;

  const refOf = (
    file: (typeof usable)[number],
    type: "resume" | "endorsement_letter"
  ) => ({
    fileName: file.originalFilename,
    id: file.slug,
    isProfileResume:
      type === "resume" &&
      profileResumeId !== null &&
      file.id === profileResumeId,
    sizeBytes: Number(file.sizeBytes),
    type,
    uploadedAt: file.createdAt.toISOString(),
  });

  const resumes = usable
    .filter(
      (file) =>
        (profileResumeId !== null && file.id === profileResumeId) ||
        types.get(file.slug) === "resume"
    )
    .map((file) => refOf(file, "resume"))
    .toSorted((left, right) => {
      if (left.isProfileResume !== right.isProfileResume) {
        return left.isProfileResume ? -1 : 1;
      }

      return right.uploadedAt.localeCompare(left.uploadedAt);
    });

  const endorsements = usable
    .filter((file) => types.get(file.slug) === "endorsement_letter")
    .map((file) => refOf(file, "endorsement_letter"));

  return Result.succeed({ endorsements, resumes });
};

const postingVisibleFor = async (
  client: TransactionClient,
  posting: StudentPostingRecord,
  now: Date,
  exact: boolean,
  excludeOfferId?: bigint
) => {
  const cheap = postingOpenProblemFor({ now, posting }) === null;

  if (!cheap) {
    return false;
  }

  if (!exact) {
    return true;
  }

  return (await freeSlotsForPosting(client, posting, now, excludeOfferId)) >= 1;
};

type EnrollmentFacts = Schema.Schema.Type<typeof enrollmentRecordSchema> | null;

type PlacementFacts = Schema.Schema.Type<typeof placementSummarySchema> | null;

const reapplyStateFor = async (
  client: TransactionClient,
  input: {
    enrollment: EnrollmentFacts;
    now: Date;
    placement: PlacementFacts;
    record: StudentApplicationRecord;
    studentId: bigint;
  }
) => {
  const outcome = reapplyEligibilityOutcomeFor({
    enrollment: input.enrollment,
    now: input.now,
    ongoingPlacement: input.placement !== null,
    posting: input.record.posting,
    recordStatus: input.record.status,
  });

  if (outcome.kind === "not_applicable") {
    return notApplicableReapplyStateFor();
  }

  if (outcome.kind === "denied") {
    return {
      allowed: false,
      href: null,
      label: "Reapply",
      reason: outcome.reason,
    };
  }

  const existing = await client.application.findFirst({
    select: { id: true },
    where: {
      postingId: input.record.posting.id,
      status: { in: ongoingApplicationStatuses },
      studentId: input.studentId,
    },
  });

  const freeSlots = await freeSlotsForPosting(
    client,
    input.record.posting,
    input.now
  );

  return reapplyAvailabilityOutcomeFor({
    existingApplication: existing !== null,
    freeSlots,
    postingSlug: input.record.posting.slug,
  });
};

const toListBase = async (
  client: TransactionClient,
  record: StudentApplicationRecord,
  interviews: Map<string, StudentInterviewSummary | null>,
  input: {
    enrollment: EnrollmentFacts;
    now: Date;
    placement: PlacementFacts;
    studentId: bigint;
  }
) => {
  const interview = interviews.get(record.slug) ?? null;

  const postingVisible = await postingVisibleFor(
    client,
    record.posting,
    input.now,
    false
  );

  const reapply = await reapplyStateFor(client, {
    enrollment: input.enrollment,
    now: input.now,
    placement: input.placement,
    record,
    studentId: input.studentId,
  });

  return toStudentApplicationListItem({
    interview,
    postingVisible,
    reapply,
    record,
  });
};

const interviewsForApplications = async (
  client: TransactionClient,
  slugs: string[]
) => {
  const result = new Map<string, StudentInterviewSummary | null>();
  const filtered = slugs.filter((slug) => slug.length > 0);

  if (filtered.length === 0) {
    return Result.succeed(result);
  }

  const rowInputs = await client.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: auditSelect,
    where: {
      action: {
        in: [
          "application.interview",
          "application.interview_cancel",
          "application.interview_confirm",
          "application.interview_reschedule_request",
        ],
      },
      entitySlug: { in: filtered },
      entityType: "application",
    },
  });

  const decodedRows = Result.all(
    rowInputs.map((row) => decodeRowResult(auditWithActorSchema, row))
  );

  if (Result.isFailure(decodedRows)) {
    return Result.fail(decodedRows.failure);
  }

  const grouped = new Map<string, AuditWithActor[]>();

  for (const row of decodedRows.success) {
    if (row.entitySlug === null) {
      continue;
    }

    const list = grouped.get(row.entitySlug) ?? [];

    list.push(row);
    grouped.set(row.entitySlug, list);
  }

  const summaries = Result.all(
    filtered.map((slug) => buildInterviewSummary(grouped.get(slug) ?? []))
  );

  if (Result.isFailure(summaries)) {
    return Result.fail(summaries.failure);
  }

  for (const [index, slug] of filtered.entries()) {
    result.set(slug, summaries.success[index] ?? null);
  }

  return Result.succeed(result);
};

export const loadStudentApplicationList = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInputs = await client.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: studentApplicationSelect,
    where: { studentId },
  });

  const decodedRecords = Result.all(
    recordInputs.map((row) =>
      decodeRowResult(studentApplicationRecordSchema, row)
    )
  );

  if (Result.isFailure(decodedRecords)) {
    return Result.fail(decodedRecords.failure);
  }

  const records = decodedRecords.success;

  const [decodedEnrollment, decodedPlacement, decodedInterviews] =
    await Promise.all([
      activeEnrollmentFor(client, studentId),
      ongoingPlacementFor(client, studentId),
      interviewsForApplications(
        client,
        records.map((record) => record.slug)
      ),
    ]);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  if (Result.isFailure(decodedInterviews)) {
    return Result.fail(decodedInterviews.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;
  const interviews = decodedInterviews.success;

  const bases = await Promise.all(
    records.map(
      async (record) =>
        await toListBase(client, record, interviews, {
          enrollment,
          now,
          placement,
          studentId,
        })
    )
  );

  return Result.all(bases);
};

export const loadStudentApplicationDetail = async (
  client: TransactionClient,
  actor: Actor,
  applicationId: string
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInput = await client.application.findFirst({
    select: studentApplicationSelect,
    where: { ...slugOrIdWhere(applicationId), studentId },
  });

  if (recordInput === null) {
    throw applicationNotFoundError("application");
  }

  const decodedRecord = decodeRowResult(
    studentApplicationRecordSchema,
    recordInput
  );

  if (Result.isFailure(decodedRecord)) {
    return Result.fail(decodedRecord.failure);
  }

  const record = decodedRecord.success;
  const offerSlugs = record.offers.map((offer) => offer.slug);

  const [
    decodedEnrollment,
    decodedPlacement,
    applicationAuditInputs,
    offerAuditInputs,
  ] = await Promise.all([
    activeEnrollmentFor(client, studentId),
    ongoingPlacementFor(client, studentId),
    client.auditLog.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: auditSelect,
      where: {
        OR: [
          { entitySlug: record.slug, entityType: "application" },
          { entityId: record.id, entityType: "application" },
        ],
      },
    }),
    offerSlugs.length === 0
      ? Promise.resolve([])
      : client.auditLog.findMany({
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: auditSelect,
          where: { entitySlug: { in: offerSlugs }, entityType: "offer" },
        }),
  ]);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;

  const decodedApplicationAudits = Result.all(
    applicationAuditInputs.map((row) =>
      decodeRowResult(auditWithActorSchema, row)
    )
  );

  if (Result.isFailure(decodedApplicationAudits)) {
    return Result.fail(decodedApplicationAudits.failure);
  }

  const decodedOfferAudits = Result.all(
    offerAuditInputs.map((row) => decodeRowResult(auditWithActorSchema, row))
  );

  if (Result.isFailure(decodedOfferAudits)) {
    return Result.fail(decodedOfferAudits.failure);
  }

  const applicationAudits = decodedApplicationAudits.success;
  const offerAudits = decodedOfferAudits.success;

  const decodedInterview = buildInterviewSummary(applicationAudits);

  if (Result.isFailure(decodedInterview)) {
    return Result.fail(decodedInterview.failure);
  }

  const interviews = new Map<string, StudentInterviewSummary | null>([
    [record.slug, decodedInterview.success],
  ]);

  const decodedBase = await toListBase(client, record, interviews, {
    enrollment,
    now,
    placement,
    studentId,
  });

  if (Result.isFailure(decodedBase)) {
    return Result.fail(decodedBase.failure);
  }

  const base = decodedBase.success;

  const pendingOffer = record.offers.find(
    (offer) => offer.status === "pending"
  );

  const postingVisible = await postingVisibleFor(
    client,
    record.posting,
    now,
    true,
    pendingOffer?.id
  );

  return studentApplicationDetailFor({
    applicationAudits,
    base,
    interview: interviews.get(record.slug) ?? null,
    offerAudits,
    postingVisible,
    record,
  });
};

export const loadStudentApplyContext = async (
  client: TransactionClient,
  actor: Actor,
  postingId: string
) => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const postingInput = await client.posting.findFirst({
    select: studentPostingSelect,
    where: slugOrIdWhere(postingId),
  });

  const decodedPosting =
    postingInput === null
      ? Result.succeed(null)
      : decodeRowResult(studentPostingRecordSchema, postingInput);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;

  if (
    posting === null ||
    posting.archivedAt !== null ||
    posting.status !== "published" ||
    posting.company.archivedAt !== null ||
    philippineDeadlineEndMs(posting.deadline) < now.getTime()
  ) {
    throw applicationNotFoundError("posting");
  }

  const [
    user,
    profile,
    decodedActiveEnrollment,
    decodedLatestEnrollment,
    skillRows,
    decodedPlacement,
    existingApplication,
    priorAttempt,
    decodedDocuments,
  ] = await Promise.all([
    client.user.findUnique({
      select: {
        email: true,
        name: true,
        phoneNumber: true,
      },
      where: { id: studentId },
    }),
    client.studentProfile.findUnique({
      select: { studentId: true },
      where: { userId: studentId },
    }),
    activeEnrollmentFor(client, studentId),
    latestEnrollmentFor(client, studentId),
    client.studentSkill.findMany({
      select: { skill: { select: { name: true, slug: true } } },
      where: { skill: { archivedAt: null }, studentId },
    }),
    ongoingPlacementFor(client, studentId),
    client.application.findFirst({
      orderBy: { appliedAt: "desc" },
      select: { slug: true },
      where: {
        postingId: posting.id,
        status: { in: ongoingApplicationStatuses },
        studentId,
      },
    }),
    client.application.findFirst({
      orderBy: { appliedAt: "desc" },
      select: { slug: true, status: true },
      where: {
        postingId: posting.id,
        status: { in: ["rejected", "withdrawn"] },
        studentId,
      },
    }),
    loadStudentDocuments(client, actor),
  ]);

  if (Result.isFailure(decodedActiveEnrollment)) {
    return Result.fail(decodedActiveEnrollment.failure);
  }

  if (Result.isFailure(decodedLatestEnrollment)) {
    return Result.fail(decodedLatestEnrollment.failure);
  }

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  if (Result.isFailure(decodedDocuments)) {
    return Result.fail(decodedDocuments.failure);
  }

  const activeEnrollment = decodedActiveEnrollment.success;
  const latestEnrollment = decodedLatestEnrollment.success;
  const placement = decodedPlacement.success;
  const documents = decodedDocuments.success;

  const freeSlots = await freeSlotsForPosting(client, posting, now);

  return toStudentApplyContext({
    activeEnrollment,
    documents,
    existingApplication,
    freeSlots,
    latestEnrollment,
    now,
    placement,
    posting,
    priorAttempt,
    profile,
    skillRows,
    user,
  });
};

export const loadStudentApplicationDocument = async (
  client: TransactionClient,
  actor: Actor,
  input: { applicationId: string; documentId: string }
) => {
  const studentId = studentIdOf(actor);

  const recordInput = await client.application.findFirst({
    select: {
      id: true,
      resumeFile: { select: { slug: true } },
      slug: true,
      studentId: true,
    },
    where: { ...slugOrIdWhere(input.applicationId), studentId },
  });

  if (recordInput === null) {
    throw applicationNotFoundError("document");
  }

  const decodedRecord = decodeRowResult(
    studentApplicationDocumentRowSchema,
    recordInput
  );

  if (Result.isFailure(decodedRecord)) {
    return Result.fail(decodedRecord.failure);
  }

  const record = decodedRecord.success;

  const submitRowInput = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { newValues: true },
    where: {
      action: "application.submit",
      entitySlug: record.slug,
      entityType: "application",
    },
  });

  const decodedSubmitRow =
    submitRowInput === null
      ? Result.succeed(null)
      : decodeRowResult(auditNewValuesRowSchema, submitRowInput);

  if (Result.isFailure(decodedSubmitRow)) {
    return Result.fail(decodedSubmitRow.failure);
  }

  const submitRow = decodedSubmitRow.success;

  const docs = nestedRecord(metadataOf(submitRow?.newValues), "documents");
  const allowed = new Set<string>();

  if (record.resumeFile !== null) {
    allowed.add(record.resumeFile.slug);
  }

  for (const value of [
    nestedRecord(docs, "resume"),
    nestedRecord(docs, "endorsement"),
  ]) {
    const slug = stringField(value, "slug") ?? stringField(value, "id");

    if (slug !== null) {
      allowed.add(slug);
    }
  }

  if (!allowed.has(input.documentId)) {
    throw applicationNotFoundError("document");
  }

  const fileInput = await client.file.findUnique({
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      storageKey: true,
    },
    where: { slug: input.documentId },
  });

  if (fileInput === null) {
    throw applicationNotFoundError("document");
  }

  const decodedFile = decodeRowResult(
    applicationDocumentFileRowSchema,
    fileInput
  );

  if (Result.isFailure(decodedFile)) {
    return Result.fail(decodedFile.failure);
  }

  const file = decodedFile.success;

  if (file.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_download");
  }

  return Result.succeed(toApplicationDocumentResponse(file));
};

export const loadStudentOffers = async (
  client: TransactionClient,
  actor: Actor
) => {
  const studentId = studentIdOf(actor);

  const offerInputs = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const decodedOffers = Result.all(
    offerInputs.map((row) => decodeRowResult(studentOfferRecordSchema, row))
  );

  if (Result.isFailure(decodedOffers)) {
    return Result.fail(decodedOffers.failure);
  }

  const rows = Result.all(decodedOffers.success.map(toOfferRow));

  if (Result.isFailure(rows)) {
    return Result.fail(rows.failure);
  }

  return Result.succeed(sortStudentOfferRows(rows.success));
};

export const loadStudentOfferDetail = async (
  client: TransactionClient,
  actor: Actor,
  offerId: string
) => {
  const studentId = studentIdOf(actor);

  const offerInput = await client.offer.findFirst({
    select: studentOfferWithPostingSelect,
    where: slugOrIdWhere(offerId),
  });

  if (offerInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decodedOffer = decodeRowResult(studentOfferRecordSchema, offerInput);

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  const now = new Date();
  const decodedPreview = await buildOfferPreview(client, offer, studentId, now);

  if (Result.isFailure(decodedPreview)) {
    return Result.fail(decodedPreview.failure);
  }

  return toStudentOfferDetail(offer, decodedPreview.success);
};

export const loadOfferComparison = async (
  client: TransactionClient,
  actor: Actor,
  offerIds: string[]
) => {
  const studentId = studentIdOf(actor);

  if (offerIds.length > 3) {
    throw applicationValidationError("offer_compare_limit");
  }

  const unique = [...new Set(offerIds)];

  if (unique.length === 0) {
    return Result.succeed([] satisfies StudentOfferRow[]);
  }

  const offerInputs = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const decodedOffers = Result.all(
    offerInputs.map((row) => decodeRowResult(studentOfferRecordSchema, row))
  );

  if (Result.isFailure(decodedOffers)) {
    return Result.fail(decodedOffers.failure);
  }

  const byRef = new Map<string, StudentOfferRecord>();

  for (const offer of decodedOffers.success) {
    byRef.set(offer.slug, offer);
    byRef.set(String(offer.id), offer);
  }

  const selected = unique.map((ref) => {
    const offer = byRef.get(ref);

    if (offer === undefined) {
      throw applicationValidationError("offer_compare_unavailable");
    }

    return toOfferRow(offer);
  });

  return Result.all(selected);
};
