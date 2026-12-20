import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type {
  ApplicationStatus as DbApplicationStatus,
  OfferStatus as DbOfferStatus,
  PlacementStatus as DbPlacementStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  ApplicationsRepositoryContract,
  ApplicationsQuery,
} from "@core/modules/applications/application/ports/applications-repository";
import type {
  ApplicationDetail,
  ApplicationRow,
  OfferRow,
} from "@core/modules/applications/domain/application";
import type {
  OfferStatus,
  ApplicationStatus,
} from "@core/modules/applications/domain/application-policy";
import {
  applicationAcknowledgmentVersion,
  canTransition,
  consentText,
  coverNoteMaxLength,
  endorsementMaxBytes,
  resumeMaxBytes,
  sharingAcknowledgmentText,
} from "@core/modules/applications/domain/application-policy";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

import {
  loadOfferComparison,
  loadStudentApplicationDetail,
  loadStudentApplicationDocument,
  loadStudentApplicationList,
  loadStudentApplyContext,
  loadStudentDocuments,
  loadStudentOfferDetail,
  loadStudentOffers,
} from "./student-application-reads";
import {
  confirmStudentInterview,
  requestStudentInterviewReschedule,
} from "./student-interview-actions";
import {
  acceptStudentOffer,
  declineStudentOffer,
  expireDueOffers,
} from "./student-offer-actions";
import {
  activeEnrollmentFor as loadActiveEnrollmentFor,
  asApplicationError,
  firstEligibilityConflictFor,
  firstPostingOpenReasonFor,
  metadataOf,
  ongoingPlacementFor,
  stringField,
  studentPostingSelect,
} from "./student-shared";
import type { StudentPostingRecord, TransactionClient } from "./student-shared";

const ongoingPlacementStatuses: DbPlacementStatus[] = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
];

const ongoingApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

const withdrawableApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

const applicationStatusToDomain: (
  status: DbApplicationStatus
) => ApplicationStatus = (status) => {
  if (status === "under_review") {
    return "under_review";
  }

  if (status === "shortlisted") {
    return "shortlisted";
  }

  if (status === "offered") {
    return "offered";
  }

  if (status === "offer_accepted") {
    return "accepted";
  }

  if (status === "offer_declined") {
    return "shortlisted";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "withdrawn" || status === "closed") {
    return "withdrawn";
  }

  if (status === "expired") {
    return "shortlisted";
  }

  return "submitted";
};

const applicationStatusesToDatabase: (
  status: ApplicationStatus
) => DbApplicationStatus[] = (status) => {
  if (status === "under_review") {
    return ["under_review"];
  }

  if (status === "shortlisted") {
    return ["shortlisted", "offer_declined", "expired"];
  }

  if (status === "offered") {
    return ["offered"];
  }

  if (status === "accepted") {
    return ["offer_accepted"];
  }

  if (status === "rejected") {
    return ["rejected"];
  }

  if (status === "withdrawn") {
    return ["withdrawn", "closed"];
  }

  if (status === "interview") {
    return [];
  }

  return ["submitted"];
};

const offerStatusToDomain: (status: DbOfferStatus) => OfferStatus = (
  status
) => {
  if (status === "accepted") {
    return "accepted";
  }

  if (status === "declined") {
    return "declined";
  }

  if (status === "expired") {
    return "expired";
  }

  if (status === "withdrawn") {
    return "withdrawn";
  }

  return "open";
};

const applicationSelect = {
  appliedAt: true,
  enrollment: {
    select: {
      program: { select: { abbreviation: true } },
      programId: true,
      yearLevel: true,
    },
  },
  enrollmentId: true,
  id: true,
  offers: {
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, expiresAt: true, slug: true, status: true },
    take: 1,
  },
  posting: {
    select: {
      company: { select: { registeredName: true } },
      companyId: true,
      id: true,
      positionTitle: true,
      postingPrograms: {
        orderBy: { programId: "asc" },
        select: { program: { select: { abbreviation: true } } },
        take: 1,
      },
      slug: true,
    },
  },
  rejectionReason: true,
  resumeFile: { select: { slug: true } },
  resumeFileId: true,
  slug: true,
  status: true,
  student: { select: { name: true } },
  studentId: true,
} as const satisfies Prisma.ApplicationSelect;

type ApplicationRecord = Prisma.ApplicationGetPayload<{
  select: typeof applicationSelect;
}>;

const programCodeFor = (record: ApplicationRecord) => {
  const first = record.posting.postingPrograms[0]?.program.abbreviation;

  if (first !== undefined && first.length > 0) {
    return first;
  }

  return record.enrollment?.program.abbreviation ?? "";
};

const nextStepFor = (record: ApplicationRecord) => {
  const [offer] = record.offers;

  if (offer === undefined || offer.status !== "pending") {
    return { at: null, note: null };
  }

  return {
    at: offer.expiresAt?.toISOString() ?? null,
    note: "Answer the offer",
  };
};

const toRow: (record: ApplicationRecord) => ApplicationRow = (record) => {
  const [offer] = record.offers;
  const nextStep = nextStepFor(record);

  return {
    applicationId: record.slug,
    companyName: record.posting.company.registeredName,
    nextStepAt: nextStep.at,
    nextStepNote: nextStep.note,
    offerDeadline: offer?.expiresAt?.toISOString() ?? null,
    offerStatus: offer === undefined ? null : offerStatusToDomain(offer.status),
    postingId: record.posting.slug,
    postingTitle: record.posting.positionTitle,
    programCode: programCodeFor(record),
    status: applicationStatusToDomain(record.status),
    studentName: record.student.name,
    submittedAt: record.appliedAt.toISOString(),
    yearLevel: record.enrollment?.yearLevel ?? 0,
  };
};

const toDetail: (record: ApplicationRecord) => ApplicationDetail = (record) => {
  const [offer] = record.offers;

  return {
    ...toRow(record),
    consentAt: record.appliedAt.toISOString(),
    endorsementDocumentId: null,
    interview: null,
    offerId: offer?.slug ?? null,
    rejectionReason: record.rejectionReason,
    resumeDocumentId: record.resumeFile?.slug ?? "",
  };
};

interface OfferRowSource {
  applicationSlug: string;
  createdAt: Date;
  expiresAt: Date | null;
  slug: string;
  status: DbOfferStatus;
}

const toOffer: (offer: OfferRowSource) => OfferRow = (offer) => ({
  applicationId: offer.applicationSlug,
  id: offer.slug,
  responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
  status: offerStatusToDomain(offer.status),
});

const trimmedOrNull = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";

  return trimmed.length === 0 ? null : trimmed;
};

const slugOrIdWhere = (value: string) => {
  if (isNumericId(value)) {
    return { OR: [{ slug: value }, { id: BigInt(value) }] };
  }

  return { slug: value };
};

const readApplication = async (client: TransactionClient, ref: string) => {
  const record = await client.application.findFirst({
    select: applicationSelect,
    where: slugOrIdWhere(ref),
  });

  if (record === null) {
    throw applicationNotFoundError("application");
  }

  return record;
};

const requireStudentProfile = async (
  client: TransactionClient,
  userId: string
) => {
  const studentId = toBigIntId(userId);

  if (studentId === null) {
    throw applicationValidationError("student_record_missing");
  }

  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId: studentId },
  });

  if (profile === null) {
    throw applicationValidationError("student_record_missing");
  }

  return studentId;
};

const resolveCompany = async (client: TransactionClient, actor: Actor) => {
  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    throw applicationNotFoundError("application");
  }

  const company = await client.company.findFirst({
    select: { employerUserId: true, id: true, slug: true },
    where: slugOrIdWhere(actor.scopeId),
  });

  if (company === null) {
    throw applicationNotFoundError("application");
  }

  return company;
};

const membershipActive = async (
  client: TransactionClient,
  company: { employerUserId: bigint | null; id: bigint },
  userId: string
) => {
  const actorId = toBigIntId(userId);

  if (actorId === null) {
    return false;
  }

  if (company.employerUserId === actorId) {
    return true;
  }

  const claim = await client.employerClaim.findFirst({
    select: { id: true },
    where: { claimantId: actorId, companyId: company.id, status: "approved" },
  });

  if (claim !== null) {
    return true;
  }

  const representative = await client.companyRepresentative.findFirst({
    select: { id: true },
    where: { companyId: company.id, status: "active", userId: actorId },
  });

  return representative !== null;
};

const resolvePosting = async (client: TransactionClient, ref: string) => {
  const posting = await client.posting.findFirst({
    select: studentPostingSelect,
    where: slugOrIdWhere(ref),
  });

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  return posting;
};

type PostingRecord = StudentPostingRecord;

const liveOfferCount = async (
  client: TransactionClient,
  postingId: bigint,
  now: Date
) =>
  await client.offer.count({
    where: {
      application: { postingId },
      expiresAt: { gt: now },
      status: "pending",
    },
  });

const ongoingPlacementCount = async (
  client: TransactionClient,
  postingId: bigint
) =>
  await client.placement.count({
    where: { postingId, status: { in: ongoingPlacementStatuses } },
  });

const slotsFreeFor = async (
  client: TransactionClient,
  posting: PostingRecord,
  now: Date
) => {
  const placements = await ongoingPlacementCount(client, posting.id);
  const live = await liveOfferCount(client, posting.id, now);

  return posting.availableSlots - placements - live;
};

const requirePostingOpen = async (
  client: TransactionClient,
  posting: PostingRecord
) => {
  const now = new Date();
  const firstProblem = firstPostingOpenReasonFor({ now, posting });

  if (firstProblem !== null) {
    throw applicationConflictError(firstProblem);
  }

  if ((await slotsFreeFor(client, posting, now)) < 1) {
    throw applicationConflictError("posting_no_free_slot");
  }

  return posting;
};

const fileUploadTypeFor = async (
  client: TransactionClient,
  file: { id: bigint; slug: string }
) => {
  const audit = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { newValues: true },
    where: {
      action: "document.upload",
      entityType: "file",
      OR: [{ entityId: file.id }, { entitySlug: file.slug }],
    },
  });

  return stringField(metadataOf(audit?.newValues), "type");
};

const requireLibraryDocument = async (
  client: TransactionClient,
  input: {
    ref: string;
    studentId: bigint;
    type: "resume" | "endorsement_letter";
  }
) => {
  const file = await client.file.findFirst({
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      scanStatus: true,
      slug: true,
      uploadedById: true,
    },
    where: slugOrIdWhere(input.ref),
  });

  const missingReason =
    input.type === "resume"
      ? "resume_document_missing"
      : "endorsement_document_missing";

  if (file === null) {
    throw applicationValidationError(missingReason);
  }

  if (file.uploadedById !== input.studentId) {
    throw applicationValidationError("document_not_owned");
  }

  if (file.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_sharing");
  }

  if (input.type === "resume") {
    const profile = await client.studentProfile.findUnique({
      select: { resumeFileId: true },
      where: { userId: input.studentId },
    });

    const isProfileResume = profile?.resumeFileId === file.id;
    const uploadType = await fileUploadTypeFor(client, file);

    if (!isProfileResume && uploadType !== "resume") {
      throw applicationValidationError(missingReason);
    }
  } else {
    const uploadType = await fileUploadTypeFor(client, file);

    if (uploadType !== "endorsement_letter") {
      throw applicationValidationError(missingReason);
    }
  }

  return file;
};

const requireApplicationEligibility = async (
  client: TransactionClient,
  input: {
    endorsementDocumentId: string;
    resumeDocumentId: string;
    studentId: bigint;
  },
  posting: PostingRecord
) => {
  const enrollment = await loadActiveEnrollmentFor(client, input.studentId);
  const placement = await ongoingPlacementFor(client, input.studentId);

  const firstProblem = firstEligibilityConflictFor({
    enrollment,
    hasPlacement: placement !== null,
    posting,
  });

  if (firstProblem !== null) {
    throw firstProblem;
  }

  if (enrollment === null) {
    throw applicationConflictError("enrollment_required");
  }

  const existing = await client.application.findFirst({
    select: { id: true },
    where: {
      postingId: posting.id,
      status: { in: ongoingApplicationStatuses },
      studentId: input.studentId,
    },
  });

  if (existing !== null) {
    throw applicationConflictError("application_already_open");
  }

  const priorAttempt = await client.application.findFirst({
    orderBy: { appliedAt: "desc" },
    select: { slug: true, status: true },
    where: {
      postingId: posting.id,
      status: { in: ["rejected", "withdrawn"] },
      studentId: input.studentId,
    },
  });

  if (!posting.allowReapply && priorAttempt !== null) {
    throw applicationConflictError("reapply_not_allowed");
  }

  const resumeFile = await requireLibraryDocument(client, {
    ref: input.resumeDocumentId,
    studentId: input.studentId,
    type: "resume",
  });

  const endorsementFile = await requireLibraryDocument(client, {
    ref: input.endorsementDocumentId,
    studentId: input.studentId,
    type: "endorsement_letter",
  });

  return { endorsementFile, enrollment, priorAttempt, resumeFile };
};

const offerSelect = {
  application: {
    select: {
      id: true,
      posting: { select: { companyId: true, id: true, slug: true } },
      slug: true,
      status: true,
      studentId: true,
    },
  },
  applicationId: true,
  createdAt: true,
  expiresAt: true,
  id: true,
  slug: true,
  status: true,
} as const;

type OfferRecord = Prisma.OfferGetPayload<{ select: typeof offerSelect }>;

const readOffer = async (client: TransactionClient, ref: string) => {
  const offer = await client.offer.findFirst({
    select: offerSelect,
    where: slugOrIdWhere(ref),
  });

  if (offer === null) {
    throw applicationNotFoundError("offer");
  }

  return offer;
};

const visibleDetailFor = async (
  client: TransactionClient,
  actor: Actor,
  record: ApplicationRecord
) => {
  if (actor.role === "student") {
    const studentId = toBigIntId(actor.userId);

    return record.studentId === studentId ? toDetail(record) : null;
  }

  if (actor.role === "employer") {
    if (
      actor.scopeType !== "company" ||
      actor.scopeId === null ||
      actor.scopeId.length === 0
    ) {
      return null;
    }

    const company = await client.company.findFirst({
      select: { id: true },
      where: slugOrIdWhere(actor.scopeId),
    });

    return company !== null && record.posting.companyId === company.id
      ? toDetail(record)
      : null;
  }

  return toDetail(record);
};

const listWhereFor = async (
  client: TransactionClient,
  query: ApplicationsQuery
) => {
  const where: Prisma.ApplicationWhereInput = {};

  if (query.actor.role === "student") {
    const studentId = toBigIntId(query.actor.userId);

    if (studentId === null) {
      return null;
    }

    where.studentId = studentId;
  }

  if (query.actor.role === "employer") {
    if (
      query.actor.scopeType !== "company" ||
      query.actor.scopeId === null ||
      query.actor.scopeId.length === 0
    ) {
      return null;
    }

    const company = await client.company.findFirst({
      select: { employerUserId: true, id: true, slug: true },
      where: slugOrIdWhere(query.actor.scopeId),
    });

    if (company === null) {
      return null;
    }

    if (!(await membershipActive(client, company, query.actor.userId))) {
      return null;
    }

    where.posting = { companyId: company.id };
  }

  const search = query.search.trim();

  if (search.length > 0) {
    where.OR = [
      { posting: { positionTitle: { contains: search, mode: "insensitive" } } },
      {
        posting: {
          company: {
            registeredName: { contains: search, mode: "insensitive" },
          },
        },
      },
    ];
  }

  if (query.status !== undefined) {
    where.status = { in: applicationStatusesToDatabase(query.status) };
  }

  return where;
};

const reviewUpdateFor = (input: {
  actorId: string;
  note: string | null;
  status: ApplicationStatus;
}) => {
  if (input.status === "interview") {
    return null;
  }

  const dbStatus =
    applicationStatusesToDatabase(input.status)[0] ?? "shortlisted";

  const data: Prisma.ApplicationUncheckedUpdateInput = {
    rejectionReason: input.status === "rejected" ? input.note : null,
    status: dbStatus,
  };

  if (input.status === "rejected") {
    data.decidedAt = new Date();
    data.decidedById = toBigIntId(input.actorId);
  }

  return data;
};

const requireSendable = async (
  client: TransactionClient,
  current: ApplicationRecord,
  companyId: bigint
) => {
  if (current.posting.companyId !== companyId) {
    throw applicationNotFoundError("application");
  }

  if (!canTransition(applicationStatusToDomain(current.status), "offered")) {
    throw applicationConflictError("application_offer_transition_invalid");
  }

  const open = await client.offer.findFirst({
    select: { id: true },
    where: { applicationId: current.id, status: "pending" },
  });

  if (open !== null) {
    throw applicationConflictError("application_offer_already_open");
  }
};

export const createPrismaApplicationsRepository = (db: Database) =>
  ({
    expireOffers: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "expire_offers"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const due = await tx.offer.findMany({
              orderBy: { expiresAt: "asc" },
              select: {
                application: {
                  select: {
                    slug: true,
                    status: true,
                    student: { select: { email: true, id: true } },
                  },
                },
                expiresAt: true,
                slug: true,
              },
              where: {
                application: { status: "offered" },
                expiresAt: { lt: input.now },
                status: "pending",
              },
            });

            if (due.length === 0) {
              return [];
            }

            const nextStatus: ApplicationStatus = "shortlisted";
            await tx.offer.updateMany({
              data: { respondedAt: input.now, status: "expired" },
              where: {
                application: { status: "offered" },
                expiresAt: { lt: input.now },
                status: "pending",
              },
            });
            await tx.application.updateMany({
              data: { status: "expired" },
              where: {
                slug: { in: due.map((row) => row.application.slug) },
                status: "offered",
              },
            });
            await Promise.all(
              due.map(async (row) => {
                const event = studentNoticeEvent({
                  recipient: {
                    email: row.application.student.email,
                    userId: String(row.application.student.id),
                  },
                  relatedId: row.slug,
                  relatedType: "offer",
                  template: studentNoticeTemplates.offerExpired,
                  variables: { status: "expired" },
                });

                await appendNoticeOutbox(tx, { payload: event.payload });
                await appendAuditRow(tx, {
                  action: "offer.expire",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  metadata: {
                    applicationId: row.application.slug,
                    responseDeadline: row.expiresAt?.toISOString() ?? "",
                  },
                  outcome: "done",
                  targetId: row.slug,
                  targetType: "offer",
                });
              })
            );

            return due.map((row) => ({
              applicationId: row.application.slug,
              applicationStatus: nextStatus,
              offerId: row.slug,
              responseDeadline: row.expiresAt?.toISOString() ?? "",
            }));
          }),
      }),

    addInterview: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "record_interview"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(
              tx,
              input.interview.applicationId
            );

            const company = await resolveCompany(tx, input.actor);

            if (current.posting.companyId !== company.id) {
              throw applicationNotFoundError("application");
            }

            const domainStatus = applicationStatusToDomain(current.status);

            if (!canTransition(domainStatus, "interview")) {
              throw applicationConflictError(
                "application_interview_transition_invalid"
              );
            }

            await appendAuditRow(tx, {
              action: "application.interview",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: {
                mode: input.interview.mode,
                notes: input.interview.notes,
                scheduledAt: input.interview.scheduledAt.toISOString(),
              },
              outcome: "done",
              targetId: current.slug,
              targetType: "application",
            });

            return toDetail(current);
          }),
      }),

    apply: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "submit_application"),
        try: async () => {
          if (input.sharingAcknowledged !== true) {
            throw applicationValidationError("sharing_acknowledgment_required");
          }

          const coverNote = input.coverNote?.trim() ?? "";

          if (coverNote.length > coverNoteMaxLength) {
            throw applicationValidationError("cover_note_too_long");
          }

          return await db.$transaction(async (tx) => {
            const studentId = await requireStudentProfile(tx, input.actorId);

            const posting = await requirePostingOpen(
              tx,
              await resolvePosting(tx, input.postingId)
            );

            const { endorsementFile, enrollment, priorAttempt, resumeFile } =
              await requireApplicationEligibility(
                tx,
                {
                  endorsementDocumentId: input.endorsementDocumentId,
                  resumeDocumentId: input.resumeDocumentId,
                  studentId,
                },
                posting
              );

            const now = new Date();

            const createdRow = await tx.application.create({
              data: {
                coverNote: coverNote.length === 0 ? null : coverNote,
                enrollmentId: enrollment.id,
                postingId: posting.id,
                resumeFileId: resumeFile.id,
                slug: randomUUID(),
                status: "submitted",
                studentId,
              },
              select: { slug: true },
            });

            const created = await readApplication(tx, createdRow.slug);

            const documentMeta = (file: {
              createdAt: Date;
              originalFilename: string;
              slug: string;
            }) => ({
              fileName: file.originalFilename,
              slug: file.slug,
              uploadedAt: file.createdAt.toISOString(),
            });

            await appendAuditRow(tx, {
              action: "application.submit",
              actorId: input.actorId,
              actorRole: "student",
              metadata: {
                acknowledgedAt: now.toISOString(),
                acknowledgmentText: sharingAcknowledgmentText,
                acknowledgmentVersion: applicationAcknowledgmentVersion,
                consentAt: now.toISOString(),
                consentText,
                coverNote: coverNote.length === 0 ? null : coverNote,
                documents: {
                  endorsement: documentMeta(endorsementFile),
                  resume: documentMeta(resumeFile),
                },
                postingId: posting.slug,
                sharingAcknowledged: true,
              },
              outcome: "done",
              targetId: created.slug,
              targetType: "application",
            });

            if (priorAttempt !== null) {
              await appendAuditRow(tx, {
                action: "application.reapply",
                actorId: input.actorId,
                actorRole: "student",
                metadata: {
                  previousApplicationId: priorAttempt.slug,
                  previousStatus: priorAttempt.status,
                },
                outcome: "done",
                targetId: created.slug,
                targetType: "application",
              });
            }

            return toRow(created);
          });
        },
      }),

    getApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_application"),
        try: async () => {
          const record = await db.application.findFirst({
            select: applicationSelect,
            where: slugOrIdWhere(input.applicationId),
          });

          if (record === null) {
            return null;
          }

          return await visibleDetailFor(db, input.actor, record);
        },
      }),

    listApplications: (query: ApplicationsQuery) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_applications"),
        try: async () => {
          const where = await listWhereFor(db, query);

          if (where === null) {
            return [];
          }

          const records = await db.application.findMany({
            orderBy: { appliedAt: "desc" },
            select: applicationSelect,
            where,
          });

          return records.map(toRow);
        },
      }),

    respondOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "answer_offer"),
        try: async () => {
          if (input.response === "accept" && input.acknowledged !== true) {
            throw applicationValidationError(
              "offer_acceptance_acknowledgment_required"
            );
          }

          const now = new Date();

          await expireDueOffers(db, now);

          if (input.response === "decline") {
            const outcome = await declineStudentOffer(db, {
              actor: input.actor,
              now,
              offerId: input.offerId,
              reason: trimmedOrNull(input.reason),
            });

            const application = await readApplication(
              db,
              outcome.applicationSlug
            );

            return {
              application: toRow(application),
              confirmation: null,
              offer: toOffer({
                applicationSlug: outcome.applicationSlug,
                ...outcome.offer,
              }),
            };
          }

          const outcome = await acceptStudentOffer(db, {
            actor: input.actor,
            now,
            offerId: input.offerId,
          });

          const application = await readApplication(
            db,
            outcome.applicationSlug
          );

          return {
            application: toRow(application),
            confirmation: outcome.confirmation,
            offer: toOffer({
              applicationSlug: outcome.applicationSlug,
              ...outcome.offer,
            }),
          };
        },
      }),

    reviewApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "save_review"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const company = await resolveCompany(tx, input.actor);

            if (current.posting.companyId !== company.id) {
              throw applicationNotFoundError("application");
            }

            const domainStatus = applicationStatusToDomain(current.status);

            if (!canTransition(domainStatus, input.status)) {
              throw applicationConflictError(
                "application_review_transition_invalid"
              );
            }

            const update = reviewUpdateFor({
              actorId: input.actor.userId,
              note: input.note,
              status: input.status,
            });

            if (update !== null) {
              await tx.application.update({
                data: update,
                where: { slug: current.slug },
              });
            }

            await appendAuditRow(tx, {
              action: "application.review",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { from: domainStatus, to: input.status },
              outcome: "done",
              reason: input.note,
              targetId: current.slug,
              targetType: "application",
            });

            return toDetail(await readApplication(tx, current.slug));
          }),
      }),

    sendOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "send_offer"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const company = await resolveCompany(tx, input.actor);
            await requireSendable(tx, current, company.id);
            const posting = await resolvePosting(tx, current.posting.slug);

            if ((await slotsFreeFor(tx, posting, new Date())) < 1) {
              throw applicationConflictError("posting_no_free_slot");
            }

            const offeredById = toBigIntId(input.actor.userId);

            if (offeredById === null) {
              throw applicationValidationError("employer_account_invalid");
            }

            const offer = await tx.offer.create({
              data: {
                applicationId: current.id,
                expiresAt: input.responseDeadline,
                offeredById,
                slug: randomUUID(),
                status: "pending",
              },
              select: {
                createdAt: true,
                expiresAt: true,
                slug: true,
                status: true,
              },
            });

            await tx.application.update({
              data: { status: "offered" },
              where: { slug: current.slug },
            });
            await appendAuditRow(tx, {
              action: "offer.send",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { applicationId: current.slug },
              outcome: "done",
              targetId: offer.slug,
              targetType: "offer",
            });

            return {
              application: toRow(await readApplication(tx, current.slug)),
              offer: toOffer({
                applicationSlug: current.slug,
                createdAt: offer.createdAt,
                expiresAt: offer.expiresAt,
                slug: offer.slug,
                status: offer.status,
              }),
            };
          }),
      }),

    withdrawApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "withdraw_application"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = await requireStudentProfile(
              tx,
              input.actor.userId
            );

            await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

            const current = await readApplication(tx, input.applicationId);

            if (current.studentId !== studentId) {
              throw applicationNotFoundError("application");
            }

            if (
              !canTransition(
                applicationStatusToDomain(current.status),
                "withdrawn"
              )
            ) {
              throw applicationConflictError("application_not_withdrawable");
            }

            const now = new Date();

            const releasedOffers = await tx.offer.findMany({
              orderBy: { createdAt: "asc" },
              select: { id: true, slug: true },
              where: { applicationId: current.id, status: "pending" },
            });

            const released = await tx.offer.updateMany({
              data: { respondedAt: now, status: "withdrawn" },
              where: { applicationId: current.id, status: "pending" },
            });

            const withdrawn = await tx.application.updateMany({
              data: { status: "withdrawn" },
              where: {
                id: current.id,
                status: { in: withdrawableApplicationStatuses },
              },
            });

            if (withdrawn.count !== 1) {
              throw applicationConflictError("application_not_withdrawable");
            }

            await appendAuditRow(tx, {
              action: "application.withdraw",
              actorId: input.actor.userId,
              actorRole: "student",
              metadata: { releasedOffers: released.count },
              outcome: "done",
              reason: input.reason,
              targetId: current.slug,
              targetType: "application",
            });

            for (const offer of releasedOffers) {
              await appendAuditRow(tx, {
                action: "offer.withdraw",
                actorId: input.actor.userId,
                actorRole: "student",
                metadata: { applicationId: current.slug },
                outcome: "done",
                reason: input.reason ?? "Application withdrawn",
                targetId: offer.slug,
                targetType: "offer",
              });
            }

            return toRow(await readApplication(tx, current.slug));
          }),
      }),

    confirmInterview: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "confirm_interview"),
        try: async () => {
          await confirmStudentInterview(db, input);

          return await loadStudentApplicationDetail(
            db,
            input.actor,
            input.applicationId
          );
        },
      }),

    compareStudentOffers: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "compare_offers"),
        try: async () => {
          await expireDueOffers(db, new Date());

          return await loadOfferComparison(db, input.actor, input.offerIds);
        },
      }),

    getStudentApplicationDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_application"),
        try: async () => {
          await expireDueOffers(db, new Date());

          return await loadStudentApplicationDetail(
            db,
            input.actor,
            input.applicationId
          );
        },
      }),

    getStudentApplicationDocument: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_document"),
        try: async () =>
          await loadStudentApplicationDocument(db, input.actor, input),
      }),

    getStudentApplyContext: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "load_application_form"),
        try: async () =>
          await loadStudentApplyContext(db, input.actor, input.postingId),
      }),

    getStudentOfferDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_offer"),
        try: async () => {
          await expireDueOffers(db, new Date());

          return await loadStudentOfferDetail(db, input.actor, input.offerId);
        },
      }),

    getStudentPublicKey: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_account_key"),
        try: async () => {
          const studentId = toBigIntId(input.actor.userId);

          if (studentId === null) {
            throw applicationNotFoundError("student_account");
          }

          const user = await db.user.findUnique({
            select: { slug: true },
            where: { id: studentId },
          });

          if (user === null) {
            throw applicationNotFoundError("student_account");
          }

          return user.slug;
        },
      }),

    listStudentApplications: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_your_applications"),
        try: async () => {
          await expireDueOffers(db, new Date());

          return await loadStudentApplicationList(db, input.actor);
        },
      }),

    listStudentDocuments: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_your_documents"),
        try: async () => await loadStudentDocuments(db, input.actor),
      }),

    listStudentOffers: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_your_offers"),
        try: async () => {
          await expireDueOffers(db, new Date());

          return await loadStudentOffers(db, input.actor);
        },
      }),

    recordStudentDocumentUpload: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "record_uploaded_file"),
        try: async () => {
          if (input.actor.role !== "student") {
            throw applicationNotFoundError("student_record_scope");
          }

          const maxBytes =
            input.type === "resume" ? resumeMaxBytes : endorsementMaxBytes;

          if (input.sizeBytes > maxBytes) {
            throw applicationValidationError(
              input.type === "resume"
                ? "resume_too_large"
                : "endorsement_too_large"
            );
          }

          const actorId = toBigIntId(input.actor.userId);

          if (actorId === null) {
            throw applicationNotFoundError("student_record_scope");
          }

          const profile = await db.studentProfile.findUnique({
            select: { id: true },
            where: { userId: actorId },
          });

          if (profile === null) {
            throw applicationNotFoundError("student_profile");
          }

          return await db.$transaction(async (tx) => {
            const created = await tx.file.create({
              data: {
                mimeType: input.mimeType,
                originalFilename: input.fileName,
                scanStatus: "pending",
                sizeBytes: BigInt(input.sizeBytes),
                slug: randomUUID(),
                storageKey: input.storageKey,
                uploadedById: actorId,
              },
              select: { slug: true },
            });

            await appendAuditRow(tx, {
              action: "document.upload",
              actorId: String(actorId),
              actorRole: "student",
              metadata: { sizeBytes: input.sizeBytes, type: input.type },
              outcome: "done",
              targetId: created.slug,
              targetType: "file",
            });

            return { documentId: created.slug, scanStatus: "pending" as const };
          });
        },
      }),

    requestInterviewReschedule: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "request_interview_time"),
        try: async () => {
          await requestStudentInterviewReschedule(db, input);

          return await loadStudentApplicationDetail(
            db,
            input.actor,
            input.applicationId
          );
        },
      }),

    withdrawOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "withdraw_offer"),
        try: async () =>
          await db.$transaction(async (tx) => {
            const offer = await readOffer(tx, input.offerId);
            const company = await resolveCompany(tx, input.actor);

            if (offer.application.posting.companyId !== company.id) {
              throw applicationNotFoundError("offer");
            }

            if (offer.status !== "pending") {
              throw applicationConflictError("offer_not_open");
            }

            const domainStatus = applicationStatusToDomain(
              offer.application.status
            );

            if (!canTransition(domainStatus, "shortlisted")) {
              throw applicationConflictError(
                "application_shortlist_transition_invalid"
              );
            }

            await tx.offer.update({
              data: { respondedAt: new Date(), status: "withdrawn" },
              where: { slug: offer.slug },
            });
            await tx.application.update({
              data: { status: "shortlisted" },
              where: { slug: offer.application.slug },
            });
            await appendAuditRow(tx, {
              action: "offer.withdraw",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              outcome: "done",
              reason: input.reason,
              targetId: offer.slug,
              targetType: "offer",
            });

            return {
              application: toRow(
                await readApplication(tx, offer.application.slug)
              ),
              offer: toOffer({
                applicationSlug: offer.application.slug,
                createdAt: offer.createdAt,
                expiresAt: offer.expiresAt,
                slug: offer.slug,
                status: "withdrawn",
              }),
            };
          }),
      }),
  }) satisfies ApplicationsRepositoryContract;
