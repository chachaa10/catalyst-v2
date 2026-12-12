import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type {
  ApplicationStatus as DbApplicationStatus,
  OfferStatus as DbOfferStatus,
  PlacementStatus as DbPlacementStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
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
  canTransition,
  eligibilityProblems,
} from "@core/modules/applications/domain/application-policy";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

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

const applicationStatusToDomain = (
  status: DbApplicationStatus
): ApplicationStatus => {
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

const applicationStatusesToDatabase = (
  status: ApplicationStatus
): DbApplicationStatus[] => {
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

const offerStatusToDomain = (status: DbOfferStatus): OfferStatus => {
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
    const empty: { at: string | null; note: string | null } = {
      at: null,
      note: null,
    };

    return empty;
  }

  return {
    at: offer.expiresAt?.toISOString() ?? null,
    note: "Answer the offer",
  };
};

const toRow = (record: ApplicationRecord): ApplicationRow => {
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

const toDetail = (record: ApplicationRecord): ApplicationDetail => {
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

const toOffer = (offer: OfferRowSource): OfferRow => ({
  applicationId: offer.applicationSlug,
  id: offer.slug,
  responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
  status: offerStatusToDomain(offer.status),
});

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
    throw notFoundError("Application not found.");
  }

  return record;
};

const requireStudentProfile = async (
  client: TransactionClient,
  userId: string
) => {
  const studentId = toBigIntId(userId);

  if (studentId === null) {
    throw validationError("The student record is missing.");
  }

  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId: studentId },
  });

  if (profile === null) {
    throw validationError("The student record is missing.");
  }

  return studentId;
};

const resolveCompany = async (client: TransactionClient, actor: Actor) => {
  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    throw notFoundError("Application not found.");
  }

  const company = await client.company.findFirst({
    select: { employerUserId: true, id: true, slug: true },
    where: slugOrIdWhere(actor.scopeId),
  });

  if (company === null) {
    throw notFoundError("Application not found.");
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
    select: {
      allowReapply: true,
      archivedAt: true,
      availableSlots: true,
      company: { select: { status: true } },
      companyId: true,
      deadline: true,
      eligibleAllPrograms: true,
      id: true,
      location: true,
      positionTitle: true,
      postingPrograms: {
        select: {
          program: {
            select: {
              abbreviation: true,
              id: true,
              ojtStartYear: true,
              requiredHoursDefault: true,
            },
          },
          programId: true,
        },
      },
      schedule: true,
      slug: true,
      status: true,
      workArrangement: true,
    },
    where: slugOrIdWhere(ref),
  });

  if (posting === null) {
    throw notFoundError("Posting not found.");
  }

  return posting;
};

type PostingRecord = Awaited<ReturnType<typeof resolvePosting>>;

const liveOfferCount = async (
  client: TransactionClient,
  postingId: bigint,
  now: Date
) =>
  await client.offer.count({
    where: {
      application: { postingId },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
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
  if (posting.company.status === "suspended") {
    throw conflictError("The school suspended recruitment for this company.");
  }

  if (posting.status !== "published" || posting.archivedAt !== null) {
    throw conflictError("The posting is not open.");
  }

  if (posting.deadline.getTime() < Date.now()) {
    throw conflictError("The deadline has passed.");
  }

  if ((await slotsFreeFor(client, posting, new Date())) < 1) {
    throw conflictError("The posting holds no free slot.");
  }

  return posting;
};

const resolveFile = async (client: TransactionClient, ref: string) => {
  const file = await client.file.findFirst({
    select: { id: true, scanStatus: true, slug: true, uploadedById: true },
    where: slugOrIdWhere(ref),
  });

  if (file === null) {
    throw validationError("Choose the file again.");
  }

  return file;
};

const requireUsableFile = async (
  client: TransactionClient,
  input: { ref: string; studentId: bigint }
) => {
  const file = await resolveFile(client, input.ref);

  if (file.uploadedById !== input.studentId) {
    throw validationError("Each file must belong to the student.");
  }

  if (file.scanStatus === "infected") {
    throw conflictError("The file is not ready for sharing.");
  }

  return file;
};

const activeEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) =>
  await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: {
      id: true,
      programId: true,
      term: { select: { status: true } },
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

type EnrollmentRecord = Awaited<ReturnType<typeof activeEnrollmentFor>>;

const eligibilityFactsFor = (input: {
  enrollment: EnrollmentRecord;
  hasPlacement: boolean;
  posting: PostingRecord;
}) => {
  const { enrollment, posting } = input;

  const matchingProgram = posting.postingPrograms.find(
    (row) => enrollment !== null && row.programId === enrollment.programId
  );

  const postingProgram = matchingProgram ?? posting.postingPrograms[0];

  const profileProgramKey =
    enrollment === null ? "none" : String(enrollment.programId);

  let postingProgramKey = profileProgramKey;

  if (
    !posting.eligibleAllPrograms &&
    postingProgram !== undefined &&
    enrollment !== null &&
    postingProgram.programId !== enrollment.programId
  ) {
    postingProgramKey = String(postingProgram.programId);
  }

  return eligibilityProblems({
    activePlacement: input.hasPlacement,
    enrolledInTerm: enrollment !== null && enrollment.term.status === "active",
    ojtStartYear: postingProgram?.program.ojtStartYear ?? 0,
    postingProgramId: postingProgramKey,
    profileProgramId: profileProgramKey,
    yearLevel: enrollment?.yearLevel ?? 0,
  });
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
  const enrollment = await activeEnrollmentFor(client, input.studentId);

  const placement = await client.placement.findFirst({
    select: { id: true },
    where: {
      status: { in: ongoingPlacementStatuses },
      studentId: input.studentId,
    },
  });

  const problems = eligibilityFactsFor({
    enrollment,
    hasPlacement: placement !== null,
    posting,
  });

  const [firstProblem] = problems;

  if (firstProblem !== undefined && firstProblem.length > 0) {
    throw conflictError(firstProblem);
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
    throw conflictError("The student already applied to this posting.");
  }

  if (!posting.allowReapply) {
    const rejected = await client.application.findFirst({
      select: { id: true },
      where: {
        postingId: posting.id,
        status: "rejected",
        studentId: input.studentId,
      },
    });

    if (rejected !== null) {
      throw conflictError("The posting takes no reapplication.");
    }
  }

  const resumeFile = await requireUsableFile(client, {
    ref: input.resumeDocumentId,
    studentId: input.studentId,
  });

  await requireUsableFile(client, {
    ref: input.endorsementDocumentId,
    studentId: input.studentId,
  });

  return { enrollment, resumeFile };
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
    throw notFoundError("Offer not found.");
  }

  return offer;
};

const requireOfferOpen = (offer: OfferRecord, studentId: bigint) => {
  if (offer.application.studentId !== studentId) {
    throw notFoundError("Offer not found.");
  }

  if (offer.status !== "pending") {
    throw conflictError("The offer is not open.");
  }

  if (offer.expiresAt !== null && offer.expiresAt.getTime() < Date.now()) {
    throw conflictError("The offer expired.");
  }

  return offer;
};

const closeCompetingApplications = async (
  client: TransactionClient,
  studentId: bigint,
  keepApplicationId: bigint
) => {
  const others = await client.application.findMany({
    select: { id: true },
    where: {
      id: { not: keepApplicationId },
      status: { in: ongoingApplicationStatuses },
      studentId,
    },
  });

  const otherIds = others.map((row) => row.id);

  if (otherIds.length === 0) {
    return 0;
  }

  await client.offer.updateMany({
    data: { respondedAt: new Date(), status: "withdrawn" },
    where: { applicationId: { in: otherIds }, status: "pending" },
  });
  await client.application.updateMany({
    data: { status: "closed" },
    where: { id: { in: otherIds } },
  });

  return otherIds.length;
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
    throw notFoundError("Application not found.");
  }

  if (!canTransition(applicationStatusToDomain(current.status), "offered")) {
    throw conflictError("The application does not take an offer.");
  }

  const open = await client.offer.findFirst({
    select: { id: true },
    where: { applicationId: current.id, status: "pending" },
  });

  if (open !== null) {
    throw conflictError("The application holds an open offer.");
  }
};

export const createPrismaApplicationsRepository = (db: Database) =>
  ({
    expireOffers: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not expire the offers."),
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not record the interview."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(
              tx,
              input.interview.applicationId
            );

            const company = await resolveCompany(tx, input.actor);

            if (current.posting.companyId !== company.id) {
              throw notFoundError("Application not found.");
            }

            const domainStatus = applicationStatusToDomain(current.status);

            if (!canTransition(domainStatus, "interview")) {
              throw conflictError(
                "The application does not take an interview."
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not submit the application."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = await requireStudentProfile(tx, input.actorId);

            const posting = await requirePostingOpen(
              tx,
              await resolvePosting(tx, input.postingId)
            );

            const { enrollment, resumeFile } =
              await requireApplicationEligibility(
                tx,
                {
                  endorsementDocumentId: input.endorsementDocumentId,
                  resumeDocumentId: input.resumeDocumentId,
                  studentId,
                },
                posting
              );

            const createdRow = await tx.application.create({
              data: {
                enrollmentId: enrollment?.id ?? null,
                postingId: posting.id,
                resumeFileId: resumeFile.id,
                slug: randomUUID(),
                status: "submitted",
                studentId,
              },
              select: { slug: true },
            });

            const created = await readApplication(tx, createdRow.slug);
            await appendAuditRow(tx, {
              action: "application.submit",
              actorId: input.actorId,
              actorRole: "student",
              metadata: { postingId: posting.slug },
              outcome: "done",
              targetId: created.slug,
              targetType: "application",
            });

            return toRow(created);
          }),
      }),

    getApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not read the application."),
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not read the applications."),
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not answer the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = await requireStudentProfile(
              tx,
              input.actor.userId
            );

            const offer = requireOfferOpen(
              await readOffer(tx, input.offerId),
              studentId
            );

            if (input.response === "decline") {
              await tx.offer.update({
                data: { respondedAt: new Date(), status: "declined" },
                where: { id: offer.id },
              });
              await tx.application.update({
                data: { status: "offer_declined" },
                where: { id: offer.applicationId },
              });
              await appendAuditRow(tx, {
                action: "offer.decline",
                actorId: input.actor.userId,
                actorRole: "student",
                outcome: "done",
                targetId: offer.slug,
                targetType: "offer",
              });

              const application = await readApplication(
                tx,
                offer.application.slug
              );

              return {
                application: toRow(application),
                offer: toOffer({
                  applicationSlug: offer.application.slug,
                  createdAt: offer.createdAt,
                  expiresAt: offer.expiresAt,
                  slug: offer.slug,
                  status: "declined",
                }),
              };
            }

            return await acceptOffer(tx, offer, studentId, input.actor.userId);
          }),
      }),

    reviewApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not save the review."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const company = await resolveCompany(tx, input.actor);

            if (current.posting.companyId !== company.id) {
              throw notFoundError("Application not found.");
            }

            const domainStatus = applicationStatusToDomain(current.status);

            if (!canTransition(domainStatus, input.status)) {
              throw conflictError(
                "The application does not move to that state."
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not send the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const company = await resolveCompany(tx, input.actor);
            await requireSendable(tx, current, company.id);
            const posting = await resolvePosting(tx, current.posting.slug);

            if ((await slotsFreeFor(tx, posting, new Date())) < 1) {
              throw conflictError("The posting holds no free slot.");
            }

            const offeredById = toBigIntId(input.actor.userId);

            if (offeredById === null) {
              throw validationError("The employer account is invalid.");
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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not withdraw the application."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const studentId = await requireStudentProfile(
              tx,
              input.actor.userId
            );

            const current = await readApplication(tx, input.applicationId);

            if (current.studentId !== studentId) {
              throw notFoundError("Application not found.");
            }

            if (
              !canTransition(
                applicationStatusToDomain(current.status),
                "withdrawn"
              )
            ) {
              throw conflictError("The application does not withdraw.");
            }

            await tx.offer.updateMany({
              data: { respondedAt: new Date(), status: "withdrawn" },
              where: { applicationId: current.id, status: "pending" },
            });
            await tx.application.update({
              data: { status: "withdrawn" },
              where: { slug: current.slug },
            });
            await appendAuditRow(tx, {
              action: "application.withdraw",
              actorId: input.actor.userId,
              actorRole: "student",
              outcome: "done",
              reason: input.reason,
              targetId: current.slug,
              targetType: "application",
            });

            return toRow(await readApplication(tx, current.slug));
          }),
      }),

    withdrawOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not withdraw the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const offer = await readOffer(tx, input.offerId);
            const company = await resolveCompany(tx, input.actor);

            if (offer.application.posting.companyId !== company.id) {
              throw notFoundError("Offer not found.");
            }

            if (offer.status !== "pending") {
              throw conflictError("The offer is not open.");
            }

            const domainStatus = applicationStatusToDomain(
              offer.application.status
            );

            if (!canTransition(domainStatus, "shortlisted")) {
              throw conflictError(
                "The application does not return to shortlist."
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

const acceptOffer = async (
  tx: TransactionClient,
  offer: OfferRecord,
  studentId: bigint,
  userId: string
) => {
  const posting = await resolvePosting(tx, offer.application.posting.slug);
  const now = new Date();
  const placements = await ongoingPlacementCount(tx, posting.id);
  const live = await liveOfferCount(tx, posting.id, now);
  const freeExcludingThis = posting.availableSlots - placements - (live - 1);

  if (freeExcludingThis < 1) {
    throw conflictError("The posting holds no free slot.");
  }

  const existingPlacement = await tx.placement.findFirst({
    select: { id: true },
    where: { status: { in: ongoingPlacementStatuses }, studentId },
  });

  if (existingPlacement !== null) {
    throw conflictError("The student already holds an active placement.");
  }

  const application = await readApplication(tx, offer.application.slug);
  const programId = await placementProgramId(tx, application, posting);

  if (programId === null) {
    throw validationError("The student record is missing.");
  }

  const program = await tx.program.findUnique({
    select: { requiredHoursDefault: true },
    where: { id: programId },
  });

  if (program === null) {
    throw validationError("The student record is missing.");
  }

  await tx.offer.update({
    data: { respondedAt: now, status: "accepted" },
    where: { slug: offer.slug },
  });
  await tx.application.update({
    data: { decidedAt: now, status: "offer_accepted" },
    where: { slug: offer.application.slug },
  });

  const closedCount = await closeCompetingApplications(
    tx,
    studentId,
    offer.applicationId
  );

  await tx.placement.create({
    data: {
      applicationId: offer.applicationId,
      companyId: posting.companyId,
      confirmedAt: now,
      enrollmentId: application.enrollmentId,
      positionTitle: posting.positionTitle,
      postingId: posting.id,
      programId,
      requiredHoursSnapshot: program.requiredHoursDefault,
      schedule: posting.schedule,
      slug: randomUUID(),
      source: "internal",
      status: "pending_requirements",
      studentId,
      workArrangement: posting.workArrangement,
      workLocation: posting.location,
    },
  });
  await appendAuditRow(tx, {
    action: "offer.accept",
    actorId: userId,
    actorRole: "student",
    metadata: {
      postingId: posting.slug,
      withdrawnApplications: closedCount,
    },
    outcome: "done",
    targetId: offer.slug,
    targetType: "offer",
  });

  return {
    application: toRow(await readApplication(tx, offer.application.slug)),
    offer: toOffer({
      applicationSlug: offer.application.slug,
      createdAt: offer.createdAt,
      expiresAt: offer.expiresAt,
      slug: offer.slug,
      status: "accepted",
    }),
  };
};

const placementProgramId = async (
  tx: TransactionClient,
  application: ApplicationRecord,
  posting: PostingRecord
) => {
  if (application.enrollmentId !== null) {
    const enrollment = await tx.enrollment.findUnique({
      select: { programId: true },
      where: { id: application.enrollmentId },
    });

    if (enrollment !== null) {
      return enrollment.programId;
    }
  }

  const first = posting.postingPrograms[0];

  return first === undefined ? null : first.programId;
};
