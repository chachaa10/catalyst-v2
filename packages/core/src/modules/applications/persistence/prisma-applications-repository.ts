import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "../../notifications/notifications.public";
import type {
  ApplicationsRepositoryShape,
  ApplicationsQuery,
  ExpiredOfferResult,
} from "../application/ports/applications-repository";
import type {
  ApplicationDetail,
  ApplicationRow,
  OfferRow,
} from "../domain/application";
import type {
  ApplicationStatus,
  InterviewMode,
  OfferStatus,
} from "../domain/application-policy";
import {
  activeApplicationStatuses,
  canTransition,
  eligibilityProblems,
  statusAfterExpiry,
} from "../domain/application-policy";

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
} as const;

interface ApplicationRecord {
  consentAt: Date;
  endorsementDocumentId: string | null;
  id: string;
  interviews: {
    id: string;
    mode: string;
    notes: string | null;
    scheduledAt: Date;
  }[];
  nextStepAt: Date | null;
  nextStepNote: string | null;
  offers: { id: string; responseDeadline: Date; status: string }[];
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
  status: string;
  submittedAt: Date;
}

const toRow = (record: ApplicationRecord): ApplicationRow => {
  const [offer] = record.offers;
  return {
    applicationId: record.id,
    companyName: record.posting.company.name,
    nextStepAt: record.nextStepAt?.toISOString() ?? null,
    nextStepNote: record.nextStepNote,
    offerDeadline: offer?.responseDeadline.toISOString() ?? null,
    offerStatus: (offer?.status as OfferStatus) ?? null,
    postingId: record.posting.id,
    postingTitle: record.posting.title,
    programCode: record.posting.program.code,
    status: record.status as ApplicationStatus,
    studentName:
      `${record.profile.firstName} ${record.profile.lastName}`.trim(),
    submittedAt: record.submittedAt.toISOString(),
    yearLevel: record.profile.yearLevel,
  };
};

const toDetail = (record: ApplicationRecord): ApplicationDetail => ({
  ...toRow(record),
  offerId: record.offers[0]?.id ?? null,
  consentAt: record.consentAt.toISOString(),
  endorsementDocumentId: record.endorsementDocumentId,
  interview: record.interviews[0]
    ? {
        id: record.interviews[0].id,
        mode: record.interviews[0].mode as InterviewMode,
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
  status: string;
}): OfferRow => ({
  applicationId: offer.applicationId,
  id: offer.id,
  responseDeadline: offer.responseDeadline.toISOString(),
  status: offer.status as OfferStatus,
});

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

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

const membershipActive = async (
  db: Database,
  input: { companyId: string; userId: string }
): Promise<boolean> => {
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

/** The employer reaches a record of the own company only. */
const employerScope = (actor: Actor): { companyId: string } => {
  if (actor.scopeType !== "company" || !actor.scopeId) {
    throw notFoundError("Application not found.");
  }
  return { companyId: actor.scopeId };
};

const readApplication = async (
  client: TransactionClient,
  applicationId: string
): Promise<ApplicationRecord> => {
  const record = await client.application.findUnique({
    select: applicationSelect,
    where: { id: applicationId },
  });
  if (!record) {
    throw notFoundError("Application not found.");
  }
  return record;
};

const scopeWhere = async (
  db: Database,
  actor: Actor
): Promise<Record<string, unknown> | null> => {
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

export const createPrismaApplicationsRepository = (
  db: Database
): ApplicationsRepositoryShape => ({
  expireOffers: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not expire the offers."),
      try: () =>
        db.$transaction(async (tx) => {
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
            data: { nextStepAt: null, nextStepNote: null, status: nextStatus },
            where: { id: { in: applicationIds }, status: "offered" },
          });
          // The notice tells the student that the answer window closed.
          await Promise.all(
            due.map(async (row) => {
              if (!row.application.profile.userId) {
                return;
              }
              const account = await tx.user.findUnique({
                select: { email: true },
                where: { id: row.application.profile.userId },
              });
              const event = studentNoticeEvent({
                recipient: {
                  email: row.application.profile.email ?? account?.email ?? "",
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
            due.map((row) =>
              appendAuditRow(tx, {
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
              })
            )
          );
          return due.map((row): ExpiredOfferResult => ({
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
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readApplication(
            tx,
            input.interview.applicationId
          );
          const { companyId } = employerScope(input.actor);
          if (current.posting.companyId !== companyId) {
            throw notFoundError("Application not found.");
          }
          if (
            !canTransition(current.status as ApplicationStatus, "interview")
          ) {
            throw conflictError("The application does not take an interview.");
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
      catch: (cause) => asAppError(cause, "Could not submit the application."),
      try: () =>
        db.$transaction(async (tx) => {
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
          if (!posting) {
            throw notFoundError("Posting not found.");
          }
          if (posting.company.status === "suspended") {
            throw conflictError(
              "The school suspended recruitment for this company."
            );
          }
          const gate = postingAcceptanceOf(posting);
          if (!gate.allowed) {
            throw conflictError(
              gate.reason ?? "The posting takes no application."
            );
          }
          const profile = await tx.studentProfile.findUnique({
            select: { programId: true, yearLevel: true },
            where: { id: profileId },
          });
          if (!profile) {
            throw validationError("The student record is missing.");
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
          if (firstProblem) {
            throw conflictError(firstProblem);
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
            throw conflictError("The student already applied to this posting.");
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
          const created = await tx.application.create({
            data: {
              consentAt: new Date(),
              endorsementDocumentId: input.endorsementDocumentId,
              postingId: posting.id,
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
            metadata: { postingId: posting.id },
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
        if (input.actor.role === "student") {
          const profileId = await profileIdFor(db, input.actor.userId);
          const owned = await db.application.findFirst({
            select: { id: true },
            where: { id: record.id, profileId },
          });
          return owned ? toDetail(record) : null;
        }
        if (input.actor.role === "employer") {
          const { companyId } = employerScope(input.actor);
          if (record.posting.companyId !== companyId) {
            return null;
          }
        }
        return toDetail(record);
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
        const records = await db.application.findMany({
          orderBy: { submittedAt: "desc" },
          select: applicationSelect,
          where: {
            ...scope,
            ...(query.status ? { status: query.status } : {}),
            ...(search.length > 0
              ? {
                  OR: [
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
                  ],
                }
              : {}),
          },
        });
        return records.map(toRow);
      },
    }),

  respondOffer: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not answer the offer."),
      try: () =>
        db.$transaction(async (tx) => {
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
          if (!offer || offer.application.profileId !== profileId) {
            throw notFoundError("Offer not found.");
          }
          if (offer.status !== "open") {
            throw conflictError("The offer is not open.");
          }
          if (offer.responseDeadline.getTime() < Date.now()) {
            throw conflictError("The offer expired.");
          }
          if (input.response === "decline") {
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
              actorId: input.actor.userId,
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
          }

          const posting = await tx.posting.findUnique({
            select: { filledSlots: true, id: true, slots: true },
            where: { id: offer.application.postingId },
          });
          if (!posting || posting.filledSlots >= posting.slots) {
            throw conflictError("The posting holds no free slot.");
          }
          await tx.offer.update({
            data: { respondedAt: new Date(), status: "accepted" },
            where: { id: offer.id },
          });
          await tx.application.update({
            data: { decidedAt: new Date(), status: "accepted" },
            where: { id: offer.applicationId },
          });
          // The other open records stop. The accepted record stays.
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
            actorId: input.actor.userId,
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
        }),
    }),

  reviewApplication: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the review."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readApplication(tx, input.applicationId);
          const { companyId } = employerScope(input.actor);
          if (current.posting.companyId !== companyId) {
            throw notFoundError("Application not found.");
          }
          if (
            !canTransition(current.status as ApplicationStatus, input.status)
          ) {
            throw conflictError("The application does not move to that state.");
          }
          const rejected = input.status === "rejected";
          await tx.application.update({
            data: {
              ...(rejected ? { decidedAt: new Date() } : {}),
              firstUsefulResponseAt: new Date(),
              nextStepAt: input.note ? new Date() : null,
              nextStepNote: input.note,
              rejectionReason: rejected ? input.note : null,
              status: input.status,
            },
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
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readApplication(tx, input.applicationId);
          const { companyId } = employerScope(input.actor);
          if (current.posting.companyId !== companyId) {
            throw notFoundError("Application not found.");
          }
          if (!canTransition(current.status as ApplicationStatus, "offered")) {
            throw conflictError("The application does not take an offer.");
          }
          const open = await tx.offer.findFirst({
            select: { id: true },
            where: { applicationId: current.id, status: "open" },
          });
          if (open) {
            throw conflictError("The application holds an open offer.");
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
      try: () =>
        db.$transaction(async (tx) => {
          const profileId = await profileIdFor(tx, input.actor.userId);
          const current = await readApplication(tx, input.applicationId);
          const owned = await tx.application.findFirst({
            select: { id: true },
            where: { id: current.id, profileId },
          });
          if (!owned) {
            throw notFoundError("Application not found.");
          }
          if (
            !canTransition(current.status as ApplicationStatus, "withdrawn")
          ) {
            throw conflictError("The application does not withdraw.");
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
      try: () =>
        db.$transaction(async (tx) => {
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
          if (!offer) {
            throw notFoundError("Offer not found.");
          }
          const { companyId } = employerScope(input.actor);
          if (offer.application.posting.companyId !== companyId) {
            throw notFoundError("Offer not found.");
          }
          if (offer.status !== "open") {
            throw conflictError("The offer is not open.");
          }
          if (
            !canTransition(
              offer.application.status as ApplicationStatus,
              "shortlisted"
            )
          ) {
            throw conflictError(
              "The application does not return to shortlist."
            );
          }
          await tx.offer.update({
            data: { withdrawReason: input.reason, status: "withdrawn" },
            where: { id: offer.id },
          });
          await tx.application.update({
            data: {
              nextStepAt: null,
              nextStepNote: null,
              status: "shortlisted",
            },
            where: { id: offer.applicationId },
          });
          await appendAuditRow(tx, {
            action: "offer.withdraw",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            outcome: "done",
            reason: input.reason,
            targetId: offer.id,
            targetType: "offer",
          });
          return {
            application: toRow(await readApplication(tx, offer.applicationId)),
            offer: toOffer({
              applicationId: offer.applicationId,
              id: offer.id,
              responseDeadline: offer.responseDeadline,
              status: "withdrawn",
            }),
          };
        }),
    }),
});

/** The posting gate for the apply command. */
const postingAcceptanceOf = (posting: {
  applicationDeadline: Date;
  filledSlots: number;
  slots: number;
  status: string;
  term: { state: string };
}): { allowed: boolean; reason: string | null } => {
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

/**
 * The file must belong to the student, hold the expected kind, and be ready.
 * The record scope check holds here, on the server.
 */
const requireUsableFile = async (
  client: TransactionClient,
  input: {
    documentId: string;
    profileId: string;
    type: "endorsement_letter" | "resume";
  }
): Promise<void> => {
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
    throw validationError("Choose the file again.");
  }
  if (
    document.ownerType !== "student_profile" ||
    document.ownerId !== input.profileId
  ) {
    throw validationError("Each file must belong to the student.");
  }
  if (document.type !== input.type) {
    throw validationError("Each file must hold the expected document type.");
  }
  if (document.scanStatus !== "ready") {
    throw conflictError("The file is not ready for sharing.");
  }
};
