import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type {
  ApplicationsRepositoryContract,
  ApplicationsQuery,
} from "@core/modules/applications/application/ports/applications-repository";
import type {
  ApplicationStatus,
  InterviewMode,
  OfferStatus,
} from "@core/modules/applications/domain/application-policy";
import {
  activeApplicationStatuses,
  applicationStatuses,
  canTransition,
  eligibilityProblems,
  interviewModes,
  offerStatuses,
  statusAfterExpiry,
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
import { Effect } from "effect";

const applicationSelect = {
  consentAt: true,
  endorsementDocumentId: true,
  id: true,
  interviews: {
    orderBy: { scheduledAt: "desc" },
    select: { id: true, mode: true, notes: true, scheduledAt: true },
    take: 1,
  },
  nextStepAt: true,
  nextStepNote: true,
  offers: {
    orderBy: { createdAt: "desc" },
    select: { id: true, responseDeadline: true, status: true },
    take: 1,
  },
  posting: {
    select: {
      company: { select: { name: true } },
      companyId: true,
      id: true,
      program: { select: { code: true } },
      title: true,
    },
  },
  profile: { select: { firstName: true, lastName: true, yearLevel: true } },
  rejectionReason: true,
  resumeDocumentId: true,
  status: true,
  submittedAt: true,
} as const satisfies Prisma.ApplicationSelect;

interface ApplicationRecord {
  consentAt: Date;
  endorsementDocumentId: string | null;
  id: string;
  interviews: {
    id: string;
    mode: InterviewMode;
    notes: string | null;
    scheduledAt: Date;
  }[];
  nextStepAt: Date | null;
  nextStepNote: string | null;
  offers: { id: string; responseDeadline: Date; status: OfferStatus }[];
  posting: {
    company: { name: string };
    companyId: string;
    id: string;
    program: { code: string };
    title: string;
  };
  profile: { firstName: string; lastName: string; yearLevel: number };
  rejectionReason: string | null;
  resumeDocumentId: string;
  status: ApplicationStatus;
  submittedAt: Date;
}

type RawApplicationRecord = Omit<
  ApplicationRecord,
  "interviews" | "offers" | "status"
> & {
  interviews: (Omit<ApplicationRecord["interviews"][number], "mode"> & {
    mode: string;
  })[];
  offers: (Omit<ApplicationRecord["offers"][number], "status"> & {
    status: string;
  })[];
  status: string;
};

const isApplicationStatus = (value: string): value is ApplicationStatus =>
  applicationStatuses.some((status) => status === value);

const requireApplicationStatus = (value: string) => {
  if (!isApplicationStatus(value)) {
    throw failureOf(
      validationError("The application holds an unknown status.")
    );
  }

  return value;
};

const isOfferStatus = (value: string): value is OfferStatus =>
  offerStatuses.some((status) => status === value);

const requireOfferStatus = (value: string) => {
  if (!isOfferStatus(value)) {
    throw failureOf(validationError("The offer holds an unknown status."));
  }

  return value;
};

const isInterviewMode = (value: string): value is InterviewMode =>
  interviewModes.some((mode) => mode === value);

const requireInterviewMode = (value: string) => {
  if (!isInterviewMode(value)) {
    throw failureOf(validationError("The interview holds an unknown mode."));
  }

  return value;
};

const normalizeRecord = (record: RawApplicationRecord) => ({
  ...record,
  interviews: record.interviews.map((interview) => ({
    ...interview,
    mode: requireInterviewMode(interview.mode),
  })),
  offers: record.offers.map((offer) => ({
    ...offer,
    status: requireOfferStatus(offer.status),
  })),
  status: requireApplicationStatus(record.status),
});

const toRow = (record: ApplicationRecord) => {
  const [offer] = record.offers;

  return {
    applicationId: record.id,
    companyName: record.posting.company.name,
    nextStepAt: record.nextStepAt?.toISOString() ?? null,
    nextStepNote: record.nextStepNote,
    offerDeadline: offer?.responseDeadline.toISOString() ?? null,
    offerStatus: offer?.status ?? null,
    postingId: record.posting.id,
    postingTitle: record.posting.title,
    programCode: record.posting.program.code,
    status: record.status,
    studentName:
      `${record.profile.firstName} ${record.profile.lastName}`.trim(),
    submittedAt: record.submittedAt.toISOString(),
    yearLevel: record.profile.yearLevel,
  };
};

const toDetail = (record: ApplicationRecord) => ({
  ...toRow(record),
  offerId: record.offers[0]?.id ?? null,
  consentAt: record.consentAt.toISOString(),
  endorsementDocumentId: record.endorsementDocumentId,
  interview: record.interviews[0]
    ? {
        id: record.interviews[0].id,
        mode: record.interviews[0].mode,
        notes: record.interviews[0].notes,
        scheduledAt: record.interviews[0].scheduledAt.toISOString(),
      }
    : null,
  rejectionReason: record.rejectionReason,
  resumeDocumentId: record.resumeDocumentId,
});

const toOffer = (offer: {
  applicationId: string;
  id: string;
  responseDeadline: Date;
  status: OfferStatus;
}) => ({
  applicationId: offer.applicationId,
  id: offer.id,
  responseDeadline: offer.responseDeadline.toISOString(),
  status: offer.status,
});

const failureOf = (error: AppError) =>
  new Error(error.message, { cause: error });

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof AppError) {
    return cause;
  }

  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  return databaseError(fallback);
};

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const profileIdFor = async (client: TransactionClient, userId: string) => {
  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId },
  });

  if (!profile) {
    throw failureOf(validationError("The student record is missing."));
  }

  return profile.id;
};

const membershipActive = async (
  db: Database,
  input: { companyId: string; userId: string }
) => {
  const membership = await db.companyMembership.findFirst({
    select: { id: true },
    where: {
      companyId: input.companyId,
      status: "active",
      userId: input.userId,
    },
  });

  return membership !== null;
};

const employerScope = (actor: Actor) => {
  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId === ""
  ) {
    throw failureOf(notFoundError("Application not found."));
  }

  return { companyId: actor.scopeId };
};

const readApplication = async (
  client: TransactionClient,
  applicationId: string
) => {
  const record = await client.application.findUnique({
    select: applicationSelect,
    where: { id: applicationId },
  });

  if (!record) {
    throw failureOf(notFoundError("Application not found."));
  }

  return record;
};

const scopeWhere = async (db: Database, actor: Actor) => {
  if (actor.role === "student") {
    return { profile: { userId: actor.userId } };
  }

  if (actor.role === "employer") {
    const { companyId } = employerScope(actor);

    if (!(await membershipActive(db, { companyId, userId: actor.userId }))) {
      return null;
    }

    return { posting: { companyId } };
  }

  return {};
};

interface ApplicationPosting {
  applicationDeadline: Date;
  company: { status: string };
  companyId: string;
  filledSlots: number;
  id: string;
  program: { ojtStartYear: number };
  programId: string;
  slots: number;
  status: string;
  term: { state: string };
  termId: string;
}

interface OfferRecord {
  application: {
    id: string;
    postingId: string;
    profileId: string;
    status: string;
  };
  applicationId: string;
  id: string;
  responseDeadline: Date;
  status: string;
}

interface WithdrawableOffer {
  application: { posting: { companyId: string }; status: string };
  applicationId: string;
  id: string;
  responseDeadline: Date;
  status: string;
}

const readVisibleDetail = async (
  db: Database,
  actor: Actor,
  record: RawApplicationRecord
) => {
  if (actor.role === "student") {
    const profileId = await profileIdFor(db, actor.userId);

    const owned = await db.application.findFirst({
      select: { id: true },
      where: { id: record.id, profileId },
    });

    return owned ? toDetail(normalizeRecord(record)) : null;
  }

  if (actor.role === "employer") {
    const { companyId } = employerScope(actor);

    return record.posting.companyId === companyId
      ? toDetail(normalizeRecord(record))
      : null;
  }

  return toDetail(normalizeRecord(record));
};

const requirePostingOpen = (posting: ApplicationPosting | null) => {
  if (!posting) {
    throw failureOf(notFoundError("Posting not found."));
  }

  if (posting.company.status === "suspended") {
    throw failureOf(
      conflictError("The school suspended recruitment for this company.")
    );
  }

  const gate = postingAcceptanceOf(posting);

  if (!gate.allowed) {
    throw failureOf(
      conflictError(gate.reason ?? "The posting takes no application.")
    );
  }

  return posting;
};

const requireApplicationEligibility = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    endorsementDocumentId: string;
    postingId: string;
    resumeDocumentId: string;
  },
  posting: ApplicationPosting,
  profileId: string
) => {
  const profile = await tx.studentProfile.findUnique({
    select: { programId: true, yearLevel: true },
    where: { id: profileId },
  });

  if (!profile) {
    throw failureOf(validationError("The student record is missing."));
  }

  const enrollment = await tx.courseEnrollment.findFirst({
    select: { id: true },
    where: {
      profileId,
      status: "active",
      termId: posting.termId,
    },
  });

  const placement = await tx.placement.findFirst({
    select: { id: true },
    where: { profileId, status: "active" },
  });

  const [firstProblem] = eligibilityProblems({
    activePlacement: placement !== null,
    enrolledInTerm: enrollment !== null,
    ojtStartYear: posting.program.ojtStartYear,
    postingProgramId: posting.programId,
    profileProgramId: profile.programId,
    yearLevel: profile.yearLevel,
  });

  if (firstProblem !== undefined && firstProblem.length > 0) {
    throw failureOf(conflictError(firstProblem));
  }

  const existing = await tx.application.findFirst({
    select: { id: true },
    where: {
      postingId: posting.id,
      profileId,
      status: { in: [...activeApplicationStatuses] },
    },
  });

  if (existing) {
    throw failureOf(
      conflictError("The student already applied to this posting.")
    );
  }

  await requireUsableFile(tx, {
    documentId: input.resumeDocumentId,
    profileId,
    type: "resume",
  });
  await requireUsableFile(tx, {
    documentId: input.endorsementDocumentId,
    profileId,
    type: "endorsement_letter",
  });
};

const requireOfferOpen = (offer: OfferRecord | null, profileId: string) => {
  if (!offer || offer.application.profileId !== profileId) {
    throw failureOf(notFoundError("Offer not found."));
  }

  if (offer.status !== "open") {
    throw failureOf(conflictError("The offer is not open."));
  }

  if (offer.responseDeadline.getTime() < Date.now()) {
    throw failureOf(conflictError("The offer expired."));
  }

  return offer;
};

const declineOffer = async (
  tx: TransactionClient,
  offer: OfferRecord,
  userId: string
) => {
  await tx.offer.update({
    data: { respondedAt: new Date(), status: "declined" },
    where: { id: offer.id },
  });

  const application = await tx.application.update({
    data: {
      status: "shortlisted",
      nextStepAt: null,
      nextStepNote: null,
    },
    select: { id: true },
    where: { id: offer.applicationId },
  });

  await appendAuditRow(tx, {
    action: "offer.decline",
    actorId: userId,
    actorRole: "student",
    outcome: "done",
    targetId: offer.id,
    targetType: "offer",
  });

  return {
    application: toRow(await readApplication(tx, application.id)),
    offer: toOffer({
      applicationId: offer.applicationId,
      id: offer.id,
      responseDeadline: offer.responseDeadline,
      status: "declined",
    }),
  };
};

const acceptOffer = async (
  tx: TransactionClient,
  offer: OfferRecord,
  profileId: string,
  userId: string
) => {
  const posting = await tx.posting.findUnique({
    select: { filledSlots: true, id: true, slots: true },
    where: { id: offer.application.postingId },
  });

  if (!posting || posting.filledSlots >= posting.slots) {
    throw failureOf(conflictError("The posting holds no free slot."));
  }

  await tx.offer.update({
    data: { respondedAt: new Date(), status: "accepted" },
    where: { id: offer.id },
  });
  await tx.application.update({
    data: { decidedAt: new Date(), status: "accepted" },
    where: { id: offer.applicationId },
  });

  const others = await tx.application.findMany({
    select: { id: true },
    where: {
      id: { not: offer.applicationId },
      profileId,
      status: { in: [...activeApplicationStatuses] },
    },
  });

  const otherIds = others.map((row) => row.id);

  if (otherIds.length > 0) {
    await tx.offer.updateMany({
      data: { respondedAt: new Date(), status: "withdrawn" },
      where: { applicationId: { in: otherIds }, status: "open" },
    });
    await tx.application.updateMany({
      data: { status: "withdrawn", withdrawnAt: new Date() },
      where: { id: { in: otherIds } },
    });
  }

  await tx.posting.update({
    data: { filledSlots: { increment: 1 } },
    where: { id: posting.id },
  });
  await appendAuditRow(tx, {
    action: "offer.accept",
    actorId: userId,
    actorRole: "student",
    metadata: {
      postingId: posting.id,
      withdrawnApplications: otherIds.length,
    },
    outcome: "done",
    targetId: offer.id,
    targetType: "offer",
  });

  return {
    application: toRow(await readApplication(tx, offer.applicationId)),
    offer: toOffer({
      applicationId: offer.applicationId,
      id: offer.id,
      responseDeadline: offer.responseDeadline,
      status: "accepted",
    }),
  };
};

const requireReviewable = (
  current: ApplicationRecord,
  companyId: string,
  status: ApplicationStatus
) => {
  if (current.posting.companyId !== companyId) {
    throw failureOf(notFoundError("Application not found."));
  }

  if (!canTransition(current.status, status)) {
    throw failureOf(
      conflictError("The application does not move to that state.")
    );
  }
};

const reviewUpdateOf = (input: {
  note: string | null;
  status: ApplicationStatus;
}) => {
  const rejected = input.status === "rejected";

  const data = {
    firstUsefulResponseAt: new Date(),
    nextStepAt: input.note !== null && input.note !== "" ? new Date() : null,
    nextStepNote: input.note,
    rejectionReason: rejected ? input.note : null,
    status: input.status,
  };

  if (rejected) {
    return { ...data, decidedAt: new Date() };
  }

  return data;
};

const requireWithdrawableOffer = (
  offer: WithdrawableOffer | null,
  companyId: string
) => {
  if (!offer) {
    throw failureOf(notFoundError("Offer not found."));
  }

  if (offer.application.posting.companyId !== companyId) {
    throw failureOf(notFoundError("Offer not found."));
  }

  if (offer.status !== "open") {
    throw failureOf(conflictError("The offer is not open."));
  }

  if (
    !canTransition(
      requireApplicationStatus(offer.application.status),
      "shortlisted"
    )
  ) {
    throw failureOf(
      conflictError("The application does not return to shortlist.")
    );
  }

  return offer;
};

export const createPrismaApplicationsRepository = (db: Database) =>
  ({
    expireOffers: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not expire the offers."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const due = await tx.offer.findMany({
              orderBy: { responseDeadline: "asc" },
              select: {
                application: {
                  select: {
                    id: true,
                    profile: { select: { email: true, userId: true } },
                    profileId: true,
                    status: true,
                  },
                },
                id: true,
                responseDeadline: true,
              },
              where: {
                application: { status: "offered" },
                responseDeadline: { lt: input.now },
                status: "open",
              },
            });

            if (due.length === 0) {
              return [];
            }

            const offerIds = due.map((row) => row.id);
            const applicationIds = due.map((row) => row.application.id);
            const nextStatus = statusAfterExpiry("offered");
            await tx.offer.updateMany({
              data: { status: "expired" },
              where: { id: { in: offerIds } },
            });
            await tx.application.updateMany({
              data: {
                nextStepAt: null,
                nextStepNote: null,
                status: nextStatus,
              },
              where: { id: { in: applicationIds }, status: "offered" },
            });

            await Promise.all(
              due.map(async (row) => {
                if (
                  row.application.profile.userId === null ||
                  row.application.profile.userId === ""
                ) {
                  return;
                }

                const account = await tx.user.findUnique({
                  select: { email: true },
                  where: { id: row.application.profile.userId },
                });

                const event = studentNoticeEvent({
                  recipient: {
                    email:
                      row.application.profile.email ?? account?.email ?? "",
                    userId: row.application.profile.userId,
                  },
                  relatedId: row.id,
                  relatedType: "offer",
                  template: studentNoticeTemplates.offerExpired,
                  variables: { status: "expired" },
                });

                await appendNoticeOutbox(tx, { payload: event.payload });
              })
            );
            await Promise.all(
              due.map(async (row) => {
                await appendAuditRow(tx, {
                  action: "offer.expire",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  metadata: {
                    applicationId: row.application.id,
                    responseDeadline: row.responseDeadline.toISOString(),
                  },
                  outcome: "done",
                  targetId: row.id,
                  targetType: "offer",
                });
              })
            );

            return due.map((row) => ({
              applicationId: row.application.id,
              applicationStatus: nextStatus,
              offerId: row.id,
              responseDeadline: row.responseDeadline.toISOString(),
            }));
          }),
      }),

    addInterview: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not record the interview."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(
              tx,
              input.interview.applicationId
            );

            const { companyId } = employerScope(input.actor);

            if (current.posting.companyId !== companyId) {
              throw failureOf(notFoundError("Application not found."));
            }

            if (!canTransition(current.status, "interview")) {
              throw failureOf(
                conflictError("The application does not take an interview.")
              );
            }

            await tx.interview.create({
              data: {
                applicationId: current.id,
                createdById: input.actor.userId,
                mode: input.interview.mode,
                notes: input.interview.notes,
                scheduledAt: input.interview.scheduledAt,
              },
            });
            await tx.application.update({
              data: {
                firstUsefulResponseAt: new Date(),
                nextStepAt: input.interview.scheduledAt,
                nextStepNote: "Interview",
                status: "interview",
              },
              where: { id: current.id },
            });
            await appendAuditRow(tx, {
              action: "application.interview",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { mode: input.interview.mode },
              outcome: "done",
              targetId: current.id,
              targetType: "application",
            });

            return toDetail(await readApplication(tx, current.id));
          }),
      }),

    apply: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not submit the application."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actorId);

            const posting = await tx.posting.findUnique({
              select: {
                applicationDeadline: true,
                company: { select: { status: true } },
                companyId: true,
                filledSlots: true,
                id: true,
                programId: true,
                program: { select: { ojtStartYear: true } },
                slots: true,
                status: true,
                termId: true,
                term: { select: { state: true } },
              },
              where: { id: input.postingId },
            });

            const openPosting = requirePostingOpen(posting);

            await requireApplicationEligibility(
              tx,
              input,
              openPosting,
              profileId
            );

            const created = await tx.application.create({
              data: {
                consentAt: new Date(),
                endorsementDocumentId: input.endorsementDocumentId,
                postingId: openPosting.id,
                profileId,
                resumeDocumentId: input.resumeDocumentId,
                status: "submitted",
              },
              select: { id: true },
            });

            await appendAuditRow(tx, {
              action: "application.submit",
              actorId: input.actorId,
              actorRole: "student",
              metadata: { postingId: openPosting.id },
              outcome: "done",
              targetId: created.id,
              targetType: "application",
            });

            return toRow(await readApplication(tx, created.id));
          }),
      }),

    getApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the application."),
        try: async () => {
          const record = await db.application.findUnique({
            select: applicationSelect,
            where: { id: input.applicationId },
          });

          if (!record) {
            return null;
          }

          return await readVisibleDetail(db, input.actor, record);
        },
      }),

    listApplications: (query: ApplicationsQuery) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the applications."),
        try: async () => {
          const scope = await scopeWhere(db, query.actor);

          if (!scope) {
            return [];
          }

          const { search } = query;

          const searchFilter: Prisma.ApplicationWhereInput[] | undefined =
            search.length > 0
              ? [
                  {
                    posting: {
                      title: { contains: search, mode: "insensitive" },
                    },
                  },
                  {
                    posting: {
                      company: {
                        name: { contains: search, mode: "insensitive" },
                      },
                    },
                  },
                ]
              : undefined;

          const where: Prisma.ApplicationWhereInput = { ...scope };

          if (searchFilter !== undefined) {
            where.OR = searchFilter;
          }

          if (query.status !== undefined) {
            where.status = query.status;
          }

          const records = await db.application.findMany({
            orderBy: { submittedAt: "desc" },
            select: applicationSelect,
            where,
          });

          return records.map((record) => toRow(normalizeRecord(record)));
        },
      }),

    respondOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not answer the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actor.userId);

            const offer = await tx.offer.findUnique({
              select: {
                applicationId: true,
                id: true,
                responseDeadline: true,
                status: true,
                application: {
                  select: {
                    id: true,
                    postingId: true,
                    profileId: true,
                    status: true,
                  },
                },
              },
              where: { id: input.offerId },
            });

            const openOffer = requireOfferOpen(offer, profileId);

            if (input.response === "decline") {
              return await declineOffer(tx, openOffer, input.actor.userId);
            }

            return await acceptOffer(
              tx,
              openOffer,
              profileId,
              input.actor.userId
            );
          }),
      }),

    reviewApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the review."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const { companyId } = employerScope(input.actor);

            requireReviewable(current, companyId, input.status);

            await tx.application.update({
              data: reviewUpdateOf(input),
              where: { id: current.id },
            });
            await appendAuditRow(tx, {
              action: "application.review",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { from: current.status, to: input.status },
              outcome: "done",
              reason: input.note,
              targetId: current.id,
              targetType: "application",
            });

            return toDetail(await readApplication(tx, current.id));
          }),
      }),

    sendOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not send the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readApplication(tx, input.applicationId);
            const { companyId } = employerScope(input.actor);

            if (current.posting.companyId !== companyId) {
              throw failureOf(notFoundError("Application not found."));
            }

            if (!canTransition(current.status, "offered")) {
              throw failureOf(
                conflictError("The application does not take an offer.")
              );
            }

            const open = await tx.offer.findFirst({
              select: { id: true },
              where: { applicationId: current.id, status: "open" },
            });

            if (open) {
              throw failureOf(
                conflictError("The application holds an open offer.")
              );
            }

            const offer = await tx.offer.create({
              data: {
                applicationId: current.id,
                createdById: input.actor.userId,
                responseDeadline: input.responseDeadline,
                status: "open",
              },
              select: { id: true },
            });

            await tx.application.update({
              data: {
                firstUsefulResponseAt: new Date(),
                nextStepAt: input.responseDeadline,
                nextStepNote: "Answer the offer",
                status: "offered",
              },
              where: { id: current.id },
            });
            await appendAuditRow(tx, {
              action: "offer.send",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { applicationId: current.id },
              outcome: "done",
              targetId: offer.id,
              targetType: "offer",
            });

            return {
              application: toRow(await readApplication(db, current.id)),
              offer: toOffer({
                applicationId: current.id,
                id: offer.id,
                responseDeadline: input.responseDeadline,
                status: "open",
              }),
            };
          }),
      }),

    withdrawApplication: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not withdraw the application."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const profileId = await profileIdFor(tx, input.actor.userId);
            const current = await readApplication(tx, input.applicationId);

            const owned = await tx.application.findFirst({
              select: { id: true },
              where: { id: current.id, profileId },
            });

            if (!owned) {
              throw failureOf(notFoundError("Application not found."));
            }

            if (!canTransition(current.status, "withdrawn")) {
              throw failureOf(
                conflictError("The application does not withdraw.")
              );
            }

            await tx.offer.updateMany({
              data: { respondedAt: new Date(), status: "withdrawn" },
              where: { applicationId: current.id, status: "open" },
            });
            await tx.application.update({
              data: {
                nextStepAt: null,
                nextStepNote: null,
                status: "withdrawn",
                withdrawCount: { increment: 1 },
                withdrawnAt: new Date(),
              },
              where: { id: current.id },
            });
            await appendAuditRow(tx, {
              action: "application.withdraw",
              actorId: input.actor.userId,
              actorRole: "student",
              outcome: "done",
              reason: input.reason,
              targetId: current.id,
              targetType: "application",
            });

            return toRow(await readApplication(db, current.id));
          }),
      }),

    withdrawOffer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not withdraw the offer."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const offer = await tx.offer.findUnique({
              select: {
                applicationId: true,
                application: {
                  select: {
                    id: true,
                    posting: { select: { companyId: true } },
                    status: true,
                  },
                },
                id: true,
                responseDeadline: true,
                status: true,
              },
              where: { id: input.offerId },
            });

            const { companyId } = employerScope(input.actor);

            const openOffer = requireWithdrawableOffer(offer, companyId);

            await tx.offer.update({
              data: { withdrawReason: input.reason, status: "withdrawn" },
              where: { id: openOffer.id },
            });
            await tx.application.update({
              data: {
                nextStepAt: null,
                nextStepNote: null,
                status: "shortlisted",
              },
              where: { id: openOffer.applicationId },
            });
            await appendAuditRow(tx, {
              action: "offer.withdraw",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              outcome: "done",
              reason: input.reason,
              targetId: openOffer.id,
              targetType: "offer",
            });

            return {
              application: toRow(
                await readApplication(tx, openOffer.applicationId)
              ),
              offer: toOffer({
                applicationId: openOffer.applicationId,
                id: openOffer.id,
                responseDeadline: openOffer.responseDeadline,
                status: "withdrawn",
              }),
            };
          }),
      }),
  }) satisfies ApplicationsRepositoryContract;

const postingAcceptanceOf = (posting: {
  applicationDeadline: Date;
  filledSlots: number;
  slots: number;
  status: string;
  term: { state: string };
}) => {
  if (posting.status !== "published") {
    return { allowed: false, reason: "The posting is not open." };
  }

  if (posting.term.state !== "active") {
    return { allowed: false, reason: "The term takes no new application." };
  }

  if (posting.applicationDeadline.getTime() < Date.now()) {
    return { allowed: false, reason: "The deadline has passed." };
  }

  if (posting.filledSlots >= posting.slots) {
    return { allowed: false, reason: "The posting holds no free slot." };
  }

  return { allowed: true, reason: null };
};

const requireUsableFile = async (
  client: TransactionClient,
  input: {
    documentId: string;
    profileId: string;
    type: "endorsement_letter" | "resume";
  }
) => {
  const document = await client.document.findUnique({
    select: {
      ownerId: true,
      ownerType: true,
      scanStatus: true,
      type: true,
    },
    where: { id: input.documentId },
  });

  if (!document) {
    throw failureOf(validationError("Choose the file again."));
  }

  if (
    document.ownerType !== "student_profile" ||
    document.ownerId !== input.profileId
  ) {
    throw failureOf(validationError("Each file must belong to the student."));
  }

  if (document.type !== input.type) {
    throw failureOf(
      validationError("Each file must hold the expected document type.")
    );
  }

  if (document.scanStatus !== "ready") {
    throw failureOf(conflictError("The file is not ready for sharing."));
  }
};
