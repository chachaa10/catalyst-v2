import { randomUUID } from "node:crypto";

import type { OfferStatus as DbOfferStatus } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
} from "@core/modules/applications/application/application-errors";
import type {
  OfferAcceptanceConfirmation,
  OfferAcceptancePreview,
} from "@core/modules/applications/domain/application";
import {
  offerAcceptanceBlockedReasonsFor,
  offerAcceptanceProblemFor,
  offerResponseConflictFor,
} from "@core/modules/applications/domain/application-rules";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";

import {
  adviserNameRowSchema,
  competingApplicationRowSchema,
  competingOfferRowSchema,
  expiredOfferRowSchema,
  externalRequestSummaryRowSchema,
  offerStudentInitialRowSchema,
  outstandingExternalRequestRowSchema,
  pendingCompetingOfferRowSchema,
  studentOfferRecordSchema,
} from "./application-row-schemas";
import {
  activeEnrollmentFor,
  freeSlotsForPosting,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  outstandingExternalRequestStatuses,
  resolveAdviserIdFor,
  slugOrIdWhere,
  studentOfferWithPostingSelect,
} from "./student-shared";
import type { StudentOfferRecord, TransactionClient } from "./student-shared";

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

export interface OfferMutationOutcome {
  applicationSlug: string;
  confirmation: OfferAcceptanceConfirmation | null;
  offer: {
    createdAt: Date;
    expiresAt: Date | null;
    slug: string;
    status: DbOfferStatus;
  };
}

export const expireDueOffers = async (db: DatabaseClient, now: Date) =>
  await runWithClient(db, async (tx) => {
    const dueInputs = await tx.offer.findMany({
      orderBy: { expiresAt: "asc" },
      select: {
        application: {
          select: {
            id: true,
            slug: true,
            student: { select: { email: true, id: true } },
          },
        },
        expiresAt: true,
        id: true,
        slug: true,
      },
      where: {
        application: { status: "offered" },
        expiresAt: { lt: now },
        status: "pending",
      },
    });

    if (dueInputs.length === 0) {
      return 0;
    }

    const due = dueInputs.map((row) => decodeRow(expiredOfferRowSchema, row));

    const expiredCounts: number[] = await Promise.all(
      due.map(async (row) => {
        const updated = await tx.offer.updateMany({
          data: { respondedAt: now, status: "expired" },
          where: { id: row.id, status: "pending" },
        });

        if (updated.count === 0) {
          return 0;
        }

        await tx.application.updateMany({
          data: { status: "expired" },
          where: { id: row.application.id, status: "offered" },
        });
        await appendAuditRow(tx, {
          action: "offer.expire",
          actorId: null,
          actorRole: "system",
          metadata: {
            applicationId: row.application.slug,
            responseDeadline: row.expiresAt?.toISOString() ?? "",
          },
          outcome: "done",
          targetId: row.slug,
          targetType: "offer",
        });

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

        return 1;
      })
    );

    return expiredCounts.reduce((total, count) => total + count, 0);
  });

const readOfferForStudent = async (
  client: TransactionClient,
  ref: string,
  studentId: bigint
) => {
  const offerInput = await client.offer.findFirst({
    select: studentOfferWithPostingSelect,
    where: slugOrIdWhere(ref),
  });

  if (offerInput === null) {
    throw applicationNotFoundError("offer");
  }

  const offer = decodeRow(studentOfferRecordSchema, offerInput);

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  return offer;
};

export const buildOfferPreview = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  studentId: bigint,
  now: Date
) => {
  const { posting } = offer.application;
  const enrollment = await activeEnrollmentFor(client, studentId);
  const placement = await ongoingPlacementFor(client, studentId);
  const freeSlots = await freeSlotsForPosting(client, posting, now, offer.id);

  const blockedReasons = offerAcceptanceBlockedReasonsFor({
    applicationStatus: offer.application.status,
    enrollment,
    freeSlots,
    now,
    offerExpiresAt: offer.expiresAt,
    offerStatus: offer.status,
    ongoingPlacement: placement !== null,
    posting,
  });

  const competingApplicationInputs = await client.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: {
      id: true,
      slug: true,
      status: true,
      posting: {
        select: {
          company: { select: { registeredName: true } },
          positionTitle: true,
        },
      },
    },
    where: {
      id: { not: offer.applicationId },
      status: { in: ongoingApplicationStatuses },
      studentId,
    },
  });

  const competingApplications = competingApplicationInputs.map((row) =>
    decodeRow(competingApplicationRowSchema, row)
  );

  const competingIds = competingApplications.map((row) => row.id);

  const competingOfferInputs =
    competingIds.length === 0
      ? []
      : await client.offer.findMany({
          orderBy: { expiresAt: "asc" },
          select: {
            application: {
              select: {
                posting: {
                  select: {
                    company: { select: { registeredName: true } },
                    positionTitle: true,
                  },
                },
              },
            },
            expiresAt: true,
            slug: true,
          },
          where: {
            applicationId: { in: competingIds },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            status: "pending",
          },
        });

  const competingOffers = competingOfferInputs.map((row) =>
    decodeRow(competingOfferRowSchema, row)
  );

  const externalRequestInputs = await client.externalPlacementRequest.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      company: { select: { registeredName: true } },
      positionTitle: true,
      slug: true,
      status: true,
    },
    where: {
      status: { in: [...outstandingExternalRequestStatuses] },
      studentId,
    },
  });

  const externalRequests = externalRequestInputs.map((row) =>
    decodeRow(externalRequestSummaryRowSchema, row)
  );

  return {
    blockedReasons,
    canAccept: blockedReasons.length === 0,
    competingApplications: competingApplications.map((row) => ({
      companyName: row.posting.company.registeredName,
      role: row.posting.positionTitle,
      slug: row.slug,
      status: row.status,
    })),
    competingOffers: competingOffers.map((row) => ({
      companyName: row.application.posting.company.registeredName,
      responseDeadline: row.expiresAt?.toISOString() ?? "",
      role: row.application.posting.positionTitle,
      slug: row.slug,
    })),
    freeSlotsExcludingThis: freeSlots,
    outstandingExternalRequests: externalRequests.map((row) => ({
      companyName: row.company.registeredName,
      role: row.positionTitle,
      slug: row.slug,
      status: row.status,
    })),
  } satisfies OfferAcceptancePreview;
};

const acceptanceFactsFor = async (
  tx: TransactionClient,
  input: { now: Date; offer: StudentOfferRecord; studentId: bigint }
) => {
  const { posting } = input.offer.application;
  const existingPlacement = await ongoingPlacementFor(tx, input.studentId);

  const freeSlots = await freeSlotsForPosting(
    tx,
    posting,
    input.now,
    input.offer.id
  );

  const enrollment = await activeEnrollmentFor(tx, input.studentId);

  const problem = offerAcceptanceProblemFor({
    applicationStatus: input.offer.application.status,
    enrollment,
    freeSlots,
    now: input.now,
    offerExpiresAt: input.offer.expiresAt,
    offerStatus: input.offer.status,
    ongoingPlacement: existingPlacement !== null,
    posting,
  });

  if (problem !== null) {
    throw applicationConflictError(problem.reason, problem.requiredYearLevel);
  }

  if (enrollment === null) {
    throw applicationConflictError("enrollment_required");
  }

  const requiredHours = enrollment.program.requiredHoursDefault;

  if (requiredHours === undefined) {
    throw applicationConflictError("program_required_hours_missing");
  }

  const adviserId = await resolveAdviserIdFor(tx, enrollment);

  const adviserInput =
    adviserId === null
      ? null
      : await tx.user.findUnique({
          select: { name: true },
          where: { id: adviserId },
        });

  const adviser =
    adviserInput === null
      ? null
      : decodeRow(adviserNameRowSchema, adviserInput);

  return {
    adviserId,
    adviserName: adviser?.name ?? null,
    enrollment,
    requiredHours,
  };
};

const acceptOfferRecords = async (
  tx: TransactionClient,
  input: { now: Date; offer: StudentOfferRecord }
) => {
  const acceptedOffer = await tx.offer.updateMany({
    data: { respondedAt: input.now, status: "accepted" },
    where: { id: input.offer.id, status: "pending" },
  });

  if (acceptedOffer.count !== 1) {
    throw applicationConflictError("offer_already_answered");
  }

  const acceptedApplication = await tx.application.updateMany({
    data: { decidedAt: input.now, status: "offer_accepted" },
    where: { id: input.offer.applicationId, status: "offered" },
  });

  if (acceptedApplication.count !== 1) {
    throw applicationConflictError("application_no_longer_open");
  }
};

const closeCompetingRecordsFor = async (
  tx: TransactionClient,
  input: {
    acceptedApplicationId: string;
    actorId: string;
    companySlug: string;
    excludeApplicationId: bigint;
    now: Date;
    studentId: bigint;
  }
) => {
  const competingApplicationInputs = await tx.application.findMany({
    orderBy: { appliedAt: "desc" },
    select: {
      id: true,
      posting: {
        select: {
          company: { select: { registeredName: true } },
          positionTitle: true,
        },
      },
      slug: true,
      status: true,
    },
    where: {
      id: { not: input.excludeApplicationId },
      status: { in: ongoingApplicationStatuses },
      studentId: input.studentId,
    },
  });

  const competingApplications = competingApplicationInputs.map((row) =>
    decodeRow(competingApplicationRowSchema, row)
  );

  const competingIds = competingApplications.map((row) => row.id);

  const pendingCompetingOfferInputs =
    competingIds.length === 0
      ? []
      : await tx.offer.findMany({
          select: {
            application: {
              select: {
                posting: {
                  select: {
                    company: { select: { registeredName: true } },
                    positionTitle: true,
                  },
                },
                slug: true,
              },
            },
            id: true,
            slug: true,
          },
          where: {
            applicationId: { in: competingIds },
            status: "pending",
          },
        });

  const pendingCompetingOffers = pendingCompetingOfferInputs.map((row) =>
    decodeRow(pendingCompetingOfferRowSchema, row)
  );

  if (pendingCompetingOffers.length > 0) {
    await tx.offer.updateMany({
      data: { respondedAt: input.now, status: "withdrawn" },
      where: {
        id: { in: pendingCompetingOffers.map((row) => row.id) },
        status: "pending",
      },
    });

    await Promise.all(
      pendingCompetingOffers.map(async (pendingOffer) => {
        await appendAuditRow(tx, {
          action: "offer.withdrawn",
          actorId: input.actorId,
          actorRole: "student",
          metadata: {
            acceptedApplicationId: input.acceptedApplicationId,
            applicationId: pendingOffer.application.slug,
          },
          outcome: "done",
          reason: "Another offer was accepted",
          targetId: pendingOffer.slug,
          targetType: "offer",
        });
      })
    );
  }

  if (competingApplications.length > 0) {
    await tx.application.updateMany({
      data: { decidedAt: input.now, status: "closed" },
      where: {
        id: { in: competingIds },
        status: { in: ongoingApplicationStatuses },
      },
    });

    await Promise.all(
      competingApplications.map(async (competing) => {
        await appendAuditRow(tx, {
          action: "application.closed",
          actorId: input.actorId,
          actorRole: "student",
          metadata: {
            acceptedApplicationId: input.acceptedApplicationId,
            companyId: input.companySlug,
            previousStatus: competing.status,
          },
          outcome: "done",
          reason: "Another offer was accepted",
          targetId: competing.slug,
          targetType: "application",
        });
      })
    );
  }

  return { competingApplications, pendingCompetingOffers };
};

const closeOutstandingExternalRequestsFor = async (
  tx: TransactionClient,
  input: {
    acceptedApplicationId: string;
    actorId: string;
    now: Date;
    studentId: bigint;
  }
) => {
  const outstandingRequestInputs = await tx.externalPlacementRequest.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      company: { select: { registeredName: true } },
      id: true,
      positionTitle: true,
      slug: true,
      status: true,
    },
    where: {
      status: { in: [...outstandingExternalRequestStatuses] },
      studentId: input.studentId,
    },
  });

  const outstandingRequests = outstandingRequestInputs.map((row) =>
    decodeRow(outstandingExternalRequestRowSchema, row)
  );

  if (outstandingRequests.length === 0) {
    return outstandingRequests;
  }

  await tx.externalPlacementRequest.updateMany({
    data: { decidedAt: input.now, status: "withdrawn" },
    where: {
      id: { in: outstandingRequests.map((row) => row.id) },
      status: { in: [...outstandingExternalRequestStatuses] },
    },
  });

  await Promise.all(
    outstandingRequests.map(async (request) => {
      await appendAuditRow(tx, {
        action: "external_request.close",
        actorId: input.actorId,
        actorRole: "student",
        metadata: {
          acceptedApplicationId: input.acceptedApplicationId,
          previousStatus: request.status,
        },
        outcome: "done",
        reason: "Another placement was confirmed",
        targetId: request.slug,
        targetType: "external_placement_request",
      });
    })
  );

  return outstandingRequests;
};

export const acceptStudentOffer = async (
  db: DatabaseClient,
  input: { actor: Actor; now: Date; offerId: string }
) => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(db, async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const initialInput = await tx.offer.findFirst({
      select: {
        application: { select: { postingId: true, studentId: true } },
        id: true,
      },
      where: slugOrIdWhere(input.offerId),
    });

    if (initialInput === null) {
      throw applicationNotFoundError("offer");
    }

    const initial = decodeRow(offerStudentInitialRowSchema, initialInput);

    if (initial.application.studentId !== studentId) {
      throw applicationNotFoundError("offer");
    }

    await tx.$queryRaw`SELECT id FROM postings WHERE id = ${initial.application.postingId} FOR UPDATE`;

    const offer = await readOfferForStudent(tx, input.offerId, studentId);

    const responseConflict = offerResponseConflictFor({
      applicationStatus: offer.application.status,
      now: input.now,
      offerExpiresAt: offer.expiresAt,
      offerStatus: offer.status,
    });

    if (responseConflict !== null) {
      throw applicationConflictError(responseConflict);
    }

    const { posting } = offer.application;

    const { adviserId, adviserName, enrollment, requiredHours } =
      await acceptanceFactsFor(tx, {
        now: input.now,
        offer,
        studentId,
      });

    await acceptOfferRecords(tx, { now: input.now, offer });

    const applicationSlug = offer.application.slug;
    const companyName = posting.company.registeredName;
    const role = posting.positionTitle;

    const { competingApplications, pendingCompetingOffers } =
      await closeCompetingRecordsFor(tx, {
        acceptedApplicationId: applicationSlug,
        actorId: input.actor.userId,
        companySlug: posting.company.slug,
        excludeApplicationId: offer.applicationId,
        now: input.now,
        studentId,
      });

    const outstandingRequests = await closeOutstandingExternalRequestsFor(tx, {
      acceptedApplicationId: applicationSlug,
      actorId: input.actor.userId,
      now: input.now,
      studentId,
    });

    const placement = await tx.placement.create({
      data: {
        adviserId,
        applicationId: offer.applicationId,
        companyId: posting.companyId,
        confirmedAt: input.now,
        enrollmentId: enrollment.id,
        positionTitle: posting.positionTitle,
        postingId: posting.id,
        programId: enrollment.programId,
        requiredHoursSnapshot: requiredHours,
        schedule: posting.schedule,
        sectionId: enrollment.sectionId,
        slug: randomUUID(),
        source: "internal",
        status: "pending_requirements",
        studentId,
        workArrangement: posting.workArrangement,
        workLocation: posting.location,
      },
      select: { slug: true },
    });

    const counts = {
      competingApplicationsClosed: competingApplications.length,
      competingOffersWithdrawn: pendingCompetingOffers.length,
      externalRequestsClosed: outstandingRequests.length,
    };

    await appendAuditRow(tx, {
      action: "offer.accept",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: {
        acceptedApplicationId: applicationSlug,
        affectedApplications: competingApplications.map((row) => row.slug),
        affectedExternalRequests: outstandingRequests.map((row) => row.slug),
        affectedOffers: pendingCompetingOffers.map((row) => row.slug),
        companyId: posting.company.slug,
        competingApplicationsClosed: counts.competingApplicationsClosed,
        competingOffersWithdrawn: counts.competingOffersWithdrawn,
        externalRequestsClosed: counts.externalRequestsClosed,
        placementId: placement.slug,
        postingId: posting.slug,
      },
      outcome: "done",
      targetId: offer.slug,
      targetType: "offer",
    });

    const confirmation: OfferAcceptanceConfirmation = {
      affectedApplications: competingApplications.map((row) => ({
        companyName: row.posting.company.registeredName,
        role: row.posting.positionTitle,
        slug: row.slug,
      })),
      affectedExternalRequests: outstandingRequests.map((row) => ({
        companyName: row.company.registeredName,
        role: row.positionTitle,
        slug: row.slug,
        status: row.status,
      })),
      affectedOffers: pendingCompetingOffers.map((row) => ({
        companyName: row.application.posting.company.registeredName,
        role: row.application.posting.positionTitle,
        slug: row.slug,
      })),
      adviserName,
      applicationId: applicationSlug,
      applicationStatus: "offer_accepted",
      companyName,
      counts,
      offerId: offer.slug,
      offerStatus: "accepted",
      placementId: placement.slug,
      placementStatus: "pending_requirements",
      requiredHoursSnapshot: requiredHours,
      role,
    };

    const outcome: OfferMutationOutcome = {
      applicationSlug,
      confirmation,
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "accepted",
      },
    };

    return outcome;
  });
};

export const declineStudentOffer = async (
  db: DatabaseClient,
  input: { actor: Actor; now: Date; offerId: string; reason: string | null }
) => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(db, async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const offer = await readOfferForStudent(tx, input.offerId, studentId);

    const responseConflict = offerResponseConflictFor({
      applicationStatus: offer.application.status,
      now: input.now,
      offerExpiresAt: offer.expiresAt,
      offerStatus: offer.status,
    });

    if (responseConflict !== null) {
      throw applicationConflictError(responseConflict);
    }

    const declined = await tx.offer.updateMany({
      data: { respondedAt: input.now, status: "declined" },
      where: { id: offer.id, status: "pending" },
    });

    if (declined.count !== 1) {
      throw applicationConflictError("offer_already_answered");
    }

    const applicationUpdate = await tx.application.updateMany({
      data: { status: "offer_declined" },
      where: { id: offer.applicationId, status: "offered" },
    });

    if (applicationUpdate.count !== 1) {
      throw applicationConflictError("application_no_longer_open");
    }

    await appendAuditRow(tx, {
      action: "offer.decline",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: {
        applicationId: offer.application.slug,
        reason: input.reason,
      },
      outcome: "done",
      reason: input.reason,
      targetId: offer.slug,
      targetType: "offer",
    });

    const outcome: OfferMutationOutcome = {
      applicationSlug: offer.application.slug,
      confirmation: null,
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "declined",
      },
    };

    return outcome;
  });
};
