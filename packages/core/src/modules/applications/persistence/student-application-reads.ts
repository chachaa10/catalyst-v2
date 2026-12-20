import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";

import type {
  StudentApplicationDetail,
  StudentApplicationListItem,
  StudentApplyContext,
  StudentDocumentLibrary,
  StudentDocumentRef,
  StudentInterviewSummary,
  StudentOfferDetail,
  StudentOfferRow,
  StudentReapplyState,
} from "../domain/application";
import {
  notApplicableReapplyStateFor,
  philippineDeadlineEndMs,
  postingOpenProblemFor,
  reapplyAvailabilityOutcomeFor,
  reapplyEligibilityOutcomeFor,
} from "../domain/application-rules";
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
    return new Map<string, string>();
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
    const audit = decodeRow(uploadAuditRowSchema, auditInput);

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

  return types;
};

export const loadStudentDocuments = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentDocumentLibrary> => {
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

  const files = fileRows.map((row) =>
    decodeRow(studentDocumentFileRowSchema, row)
  );

  const types = await listUploadAuditTypes(client, files);
  const usable = files.filter((file) => file.scanStatus !== "infected");
  const profileResumeId = profile?.resumeFileId ?? null;

  const refOf = (
    file: (typeof usable)[number],
    type: "resume" | "endorsement_letter"
  ): StudentDocumentRef => ({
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

  return { endorsements, resumes };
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

const reapplyStateFor = async (
  client: TransactionClient,
  input: {
    enrollment: Awaited<ReturnType<typeof activeEnrollmentFor>>;
    now: Date;
    placement: Awaited<ReturnType<typeof ongoingPlacementFor>>;
    record: StudentApplicationRecord;
    studentId: bigint;
  }
): Promise<StudentReapplyState> => {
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
    enrollment: Awaited<ReturnType<typeof activeEnrollmentFor>>;
    now: Date;
    placement: Awaited<ReturnType<typeof ongoingPlacementFor>>;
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
    return result;
  }

  const rowInputs = await client.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: auditSelect,
    where: {
      action: {
        in: [
          "application.interview",
          "application.interview_confirm",
          "application.interview_reschedule_request",
        ],
      },
      entitySlug: { in: filtered },
      entityType: "application",
    },
  });

  const rows = rowInputs.map((row) => decodeRow(auditWithActorSchema, row));
  const grouped = new Map<string, AuditWithActor[]>();

  for (const row of rows) {
    if (row.entitySlug === null) {
      continue;
    }

    const list = grouped.get(row.entitySlug) ?? [];

    list.push(row);
    grouped.set(row.entitySlug, list);
  }

  for (const slug of filtered) {
    result.set(slug, buildInterviewSummary(grouped.get(slug) ?? []));
  }

  return result;
};

export const loadStudentApplicationList = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentApplicationListItem[]> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInputs = await client.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: studentApplicationSelect,
    where: { studentId },
  });

  const records = recordInputs.map((row) =>
    decodeRow(studentApplicationRecordSchema, row)
  );

  const [enrollment, placement, interviews] = await Promise.all([
    activeEnrollmentFor(client, studentId),
    ongoingPlacementFor(client, studentId),
    interviewsForApplications(
      client,
      records.map((record) => record.slug)
    ),
  ]);

  return await Promise.all(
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
};

export const loadStudentApplicationDetail = async (
  client: TransactionClient,
  actor: Actor,
  applicationId: string
): Promise<StudentApplicationDetail> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const recordInput = await client.application.findFirst({
    select: studentApplicationSelect,
    where: { ...slugOrIdWhere(applicationId), studentId },
  });

  if (recordInput === null) {
    throw applicationNotFoundError("application");
  }

  const record = decodeRow(studentApplicationRecordSchema, recordInput);
  const offerSlugs = record.offers.map((offer) => offer.slug);

  const [enrollment, placement, applicationAuditInputs, offerAuditInputs] =
    await Promise.all([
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

  const applicationAudits = applicationAuditInputs.map((row) =>
    decodeRow(auditWithActorSchema, row)
  );

  const offerAudits = offerAuditInputs.map((row) =>
    decodeRow(auditWithActorSchema, row)
  );

  const interviews = new Map<string, StudentInterviewSummary | null>([
    [record.slug, buildInterviewSummary(applicationAudits)],
  ]);

  const base = await toListBase(client, record, interviews, {
    enrollment,
    now,
    placement,
    studentId,
  });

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
): Promise<StudentApplyContext> => {
  const studentId = studentIdOf(actor);
  const now = new Date();

  const postingInput = await client.posting.findFirst({
    select: studentPostingSelect,
    where: slugOrIdWhere(postingId),
  });

  const posting =
    postingInput === null
      ? null
      : decodeRow(studentPostingRecordSchema, postingInput);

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
    activeEnrollment,
    latestEnrollment,
    skillRows,
    placement,
    existingApplication,
    priorAttempt,
    documents,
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

  const record = decodeRow(studentApplicationDocumentRowSchema, recordInput);

  const submitRowInput = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { newValues: true },
    where: {
      action: "application.submit",
      entitySlug: record.slug,
      entityType: "application",
    },
  });

  const submitRow =
    submitRowInput === null
      ? null
      : decodeRow(auditNewValuesRowSchema, submitRowInput);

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

  const file = decodeRow(applicationDocumentFileRowSchema, fileInput);

  if (file.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_download");
  }

  return toApplicationDocumentResponse(file);
};

export const loadStudentOffers = async (
  client: TransactionClient,
  actor: Actor
): Promise<StudentOfferRow[]> => {
  const studentId = studentIdOf(actor);

  const offerInputs = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const offers = offerInputs.map((row) =>
    decodeRow(studentOfferRecordSchema, row)
  );

  const rows = offers.map(toOfferRow);

  return sortStudentOfferRows(rows);
};

export const loadStudentOfferDetail = async (
  client: TransactionClient,
  actor: Actor,
  offerId: string
): Promise<StudentOfferDetail> => {
  const studentId = studentIdOf(actor);

  const offerInput = await client.offer.findFirst({
    select: studentOfferWithPostingSelect,
    where: slugOrIdWhere(offerId),
  });

  if (offerInput === null) {
    throw applicationNotFoundError("offer");
  }

  const offer = decodeRow(studentOfferRecordSchema, offerInput);

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  const now = new Date();
  const preview = await buildOfferPreview(client, offer, studentId, now);

  return toStudentOfferDetail(offer, preview);
};

export const loadOfferComparison = async (
  client: TransactionClient,
  actor: Actor,
  offerIds: string[]
): Promise<StudentOfferRow[]> => {
  const studentId = studentIdOf(actor);

  if (offerIds.length > 3) {
    throw applicationValidationError("offer_compare_limit");
  }

  const unique = [...new Set(offerIds)];

  if (unique.length === 0) {
    return [];
  }

  const offerInputs = await client.offer.findMany({
    select: studentOfferWithPostingSelect,
    where: { application: { studentId } },
  });

  const offers = offerInputs.map((row) =>
    decodeRow(studentOfferRecordSchema, row)
  );

  const byRef = new Map<string, StudentOfferRecord>();

  for (const offer of offers) {
    byRef.set(offer.slug, offer);
    byRef.set(String(offer.id), offer);
  }

  const selected: StudentOfferRow[] = [];

  for (const ref of unique) {
    const offer = byRef.get(ref);

    if (offer === undefined) {
      throw applicationValidationError("offer_compare_unavailable");
    }

    selected.push(toOfferRow(offer));
  }

  return selected;
};
