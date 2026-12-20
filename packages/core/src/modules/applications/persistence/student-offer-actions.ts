import { randomUUID } from "node:crypto";

import type { OfferStatus as DbOfferStatus } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
} from "@core/modules/applications/application/application-errors";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";

import type {
  OfferAcceptanceConfirmation,
  OfferAcceptancePreview,
} from "../domain/application";
import {
  activeEnrollmentFor,
  eligibilityProblemsForEnrollment,
  firstEligibilityConflictFor,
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
    const due = await tx.offer.findMany({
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

    if (due.length === 0) {
      return 0;
    }

    let expiredCount = 0;

    for (const row of due) {
      const updated = await tx.offer.updateMany({
        data: { respondedAt: now, status: "expired" },
        where: { id: row.id, status: "pending" },
      });

      if (updated.count === 0) {
        continue;
      }

      expiredCount += 1;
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
    }

    return expiredCount;
  });

const readOfferForStudent = async (
  client: TransactionClient,
  ref: string,
  studentId: bigint
) => {
  const offer = await client.offer.findFirst({
    select: studentOfferWithPostingSelect,
    where: slugOrIdWhere(ref),
  });

  if (offer === null || offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  return offer;
};

export const buildOfferPreview = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  studentId: bigint,
  now: Date
): Promise<OfferAcceptancePreview> => {
  const { posting } = offer.application;
  const enrollment = await activeEnrollmentFor(client, studentId);
  const placement = await ongoingPlacementFor(client, studentId);
  const freeSlots = await freeSlotsForPosting(client, posting, now, offer.id);

  const blockedReasons: string[] = [];

  if (offer.status !== "pending") {
    blockedReasons.push("The offer is not open.");
  }

  if (offer.expiresAt !== null && offer.expiresAt.getTime() <= now.getTime()) {
    blockedReasons.push("The offer expired.");
  }

  if (offer.application.status !== "offered") {
    blockedReasons.push("The application is no longer open.");
  }

  if (posting.archivedAt !== null) {
    blockedReasons.push("The posting is no longer open.");
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    blockedReasons.push("The posting is not open.");
  }

  if (
    posting.company.suspendedAt !== null ||
    posting.company.status === "suspended"
  ) {
    blockedReasons.push("The school suspended recruitment for this company.");
  } else if (posting.company.status !== "verified") {
    blockedReasons.push("The company is not verified for recruitment.");
  }

  if (posting.company.archivedAt !== null) {
    blockedReasons.push("The company is no longer available.");
  }

  if (freeSlots < 1) {
    blockedReasons.push("The posting holds no free slot.");
  }

  if (placement !== null) {
    blockedReasons.push("You already hold an ongoing placement.");
  }

  blockedReasons.push(
    ...eligibilityProblemsForEnrollment({
      enrollment,
      hasPlacement: placement !== null,
      posting,
    })
  );

  if (
    enrollment === null ||
    !Number.isInteger(enrollment.program.requiredHoursDefault) ||
    enrollment.program.requiredHoursDefault <= 0
  ) {
    blockedReasons.push("The program has no required hours target.");
  }

  const competingApplications = await client.application.findMany({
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

  const competingIds = competingApplications.map((row) => row.id);

  const competingOffers =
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

  const externalRequests = await client.externalPlacementRequest.findMany({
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

  return {
    blockedReasons: [...new Set(blockedReasons)],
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
  };
};

export const acceptStudentOffer = async (
  db: DatabaseClient,
  input: { actor: Actor; now: Date; offerId: string }
): Promise<OfferMutationOutcome> => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(db, async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const initial = await tx.offer.findFirst({
      select: {
        application: { select: { postingId: true, studentId: true } },
        id: true,
      },
      where: slugOrIdWhere(input.offerId),
    });

    if (initial === null || initial.application.studentId !== studentId) {
      throw applicationNotFoundError("offer");
    }

    await tx.$queryRaw`SELECT id FROM postings WHERE id = ${initial.application.postingId} FOR UPDATE`;

    const offer = await readOfferForStudent(tx, input.offerId, studentId);

    const expiredByTime =
      offer.expiresAt !== null &&
      offer.expiresAt.getTime() <= input.now.getTime();

    if (
      offer.status === "expired" ||
      (offer.status === "pending" && expiredByTime)
    ) {
      throw applicationConflictError("offer_expired");
    }

    if (offer.status !== "pending") {
      throw applicationConflictError("offer_no_longer_open");
    }

    if (offer.application.status !== "offered") {
      throw applicationConflictError("application_no_longer_open");
    }

    const { posting } = offer.application;

    if (posting.archivedAt !== null) {
      throw applicationConflictError("posting_archived");
    }

    if (posting.status !== "published" && posting.status !== "closed") {
      throw applicationConflictError("posting_not_open");
    }

    if (
      posting.company.suspendedAt !== null ||
      posting.company.status === "suspended"
    ) {
      throw applicationConflictError("company_suspended");
    }

    if (posting.company.archivedAt !== null) {
      throw applicationConflictError("company_unavailable");
    }

    if (posting.company.status !== "verified") {
      throw applicationConflictError("company_unverified");
    }

    const existingPlacement = await ongoingPlacementFor(tx, studentId);

    if (existingPlacement !== null) {
      throw applicationConflictError("ongoing_placement_exists");
    }

    const freeSlots = await freeSlotsForPosting(
      tx,
      posting,
      input.now,
      offer.id
    );

    if (freeSlots < 1) {
      throw applicationConflictError("posting_no_free_slot");
    }

    const enrollment = await activeEnrollmentFor(tx, studentId);

    if (enrollment === null) {
      throw applicationConflictError("enrollment_required");
    }

    const eligibilityConflict = firstEligibilityConflictFor({
      enrollment,
      hasPlacement: false,
      posting,
    });

    if (eligibilityConflict !== null) {
      throw eligibilityConflict;
    }

    const requiredHours = enrollment.program.requiredHoursDefault;

    if (!Number.isInteger(requiredHours) || requiredHours <= 0) {
      throw applicationConflictError("program_required_hours_missing");
    }

    const adviserId = await resolveAdviserIdFor(tx, enrollment);

    const adviser =
      adviserId === null
        ? null
        : await tx.user.findUnique({
            select: { name: true },
            where: { id: adviserId },
          });

    const adviserName = adviser?.name ?? null;

    const acceptedOffer = await tx.offer.updateMany({
      data: { respondedAt: input.now, status: "accepted" },
      where: { id: offer.id, status: "pending" },
    });

    if (acceptedOffer.count !== 1) {
      throw applicationConflictError("offer_already_answered");
    }

    const acceptedApplication = await tx.application.updateMany({
      data: { decidedAt: input.now, status: "offer_accepted" },
      where: { id: offer.applicationId, status: "offered" },
    });

    if (acceptedApplication.count !== 1) {
      throw applicationConflictError("application_no_longer_open");
    }

    const applicationSlug = offer.application.slug;
    const companyName = posting.company.registeredName;
    const role = posting.positionTitle;

    const competingApplications = await tx.application.findMany({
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
        id: { not: offer.applicationId },
        status: { in: ongoingApplicationStatuses },
        studentId,
      },
    });

    const competingIds = competingApplications.map((row) => row.id);

    const pendingCompetingOffers =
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

    if (pendingCompetingOffers.length > 0) {
      await tx.offer.updateMany({
        data: { respondedAt: input.now, status: "withdrawn" },
        where: {
          id: { in: pendingCompetingOffers.map((row) => row.id) },
          status: "pending",
        },
      });

      for (const pendingOffer of pendingCompetingOffers) {
        await appendAuditRow(tx, {
          action: "offer.withdrawn",
          actorId: input.actor.userId,
          actorRole: "student",
          metadata: {
            acceptedApplicationId: applicationSlug,
            applicationId: pendingOffer.application.slug,
          },
          outcome: "done",
          reason: "Another offer was accepted",
          targetId: pendingOffer.slug,
          targetType: "offer",
        });
      }
    }

    if (competingApplications.length > 0) {
      await tx.application.updateMany({
        data: { decidedAt: input.now, status: "closed" },
        where: {
          id: { in: competingIds },
          status: { in: ongoingApplicationStatuses },
        },
      });

      for (const competing of competingApplications) {
        await appendAuditRow(tx, {
          action: "application.closed",
          actorId: input.actor.userId,
          actorRole: "student",
          metadata: {
            acceptedApplicationId: applicationSlug,
            companyId: posting.company.slug,
            previousStatus: competing.status,
          },
          outcome: "done",
          reason: "Another offer was accepted",
          targetId: competing.slug,
          targetType: "application",
        });
      }
    }

    const outstandingRequests = await tx.externalPlacementRequest.findMany({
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
        studentId,
      },
    });

    if (outstandingRequests.length > 0) {
      await tx.externalPlacementRequest.updateMany({
        data: { decidedAt: input.now, status: "withdrawn" },
        where: {
          id: { in: outstandingRequests.map((row) => row.id) },
          status: { in: [...outstandingExternalRequestStatuses] },
        },
      });

      for (const request of outstandingRequests) {
        await appendAuditRow(tx, {
          action: "external_request.close",
          actorId: input.actor.userId,
          actorRole: "student",
          metadata: {
            acceptedApplicationId: applicationSlug,
            previousStatus: request.status,
          },
          outcome: "done",
          reason: "Another placement was confirmed",
          targetId: request.slug,
          targetType: "external_placement_request",
        });
      }
    }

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

    return {
      applicationSlug,
      confirmation,
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "accepted",
      },
    };
  });
};

export const declineStudentOffer = async (
  db: DatabaseClient,
  input: { actor: Actor; now: Date; offerId: string; reason: string | null }
): Promise<OfferMutationOutcome> => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(db, async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const offer = await readOfferForStudent(tx, input.offerId, studentId);

    const expiredByTime =
      offer.expiresAt !== null &&
      offer.expiresAt.getTime() <= input.now.getTime();

    if (
      offer.status === "expired" ||
      (offer.status === "pending" && expiredByTime)
    ) {
      throw applicationConflictError("offer_expired");
    }

    if (offer.status !== "pending") {
      throw applicationConflictError("offer_no_longer_open");
    }

    if (offer.application.status !== "offered") {
      throw applicationConflictError("application_no_longer_open");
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

    return {
      applicationSlug: offer.application.slug,
      confirmation: null,
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "declined",
      },
    };
  });
};
