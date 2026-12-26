import { randomUUID } from "node:crypto";

import type { OfferStatus as DbOfferStatus } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
} from "@core/modules/applications/application/application-errors";
import type { ApplicationAuditEvent } from "@core/modules/applications/application/ports/applications-ports";
import type {
  OfferAcceptanceConfirmation,
  OfferAcceptancePreview,
} from "@core/modules/applications/domain/application";
import {
  offerAcceptanceBlockedReasonsFor,
  offerAcceptanceProblemFor,
  offerResponseConflictFor,
} from "@core/modules/applications/domain/application-rules";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result } from "effect";

import {
  adviserNameRowSchema,
  competingApplicationRowSchema,
  competingOfferRowSchema,
  externalRequestSummaryRowSchema,
  offerStudentInitialRowSchema,
  outstandingExternalRequestRowSchema,
  pendingCompetingOfferRowSchema,
  studentOfferRecordSchema,
} from "./application-row-schemas";
import { cancelFutureInterviewsWithClient } from "./interview-rounds";
import type { CancelledInterviewNotice } from "./interview-rounds";
import {
  activeEnrollmentFor,
  cohortSnapshotFor,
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
  auditEvents: readonly ApplicationAuditEvent[];
  confirmation: OfferAcceptanceConfirmation | null;
  interviewNotices?: readonly CancelledInterviewNotice[];
  offer: {
    createdAt: Date;
    expiresAt: Date | null;
    slug: string;
    status: DbOfferStatus;
  };
}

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

  const decoded = decodeRowResult(studentOfferRecordSchema, offerInput);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const offer = decoded.success;

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  return Result.succeed(offer);
};

export const buildOfferPreview = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  studentId: bigint,
  now: Date
) => {
  const { posting } = offer.application;
  const decodedEnrollment = await activeEnrollmentFor(client, studentId);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  const decodedPlacement = await ongoingPlacementFor(client, studentId);

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;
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

  const decodedCompetitors = Result.all(
    competingApplicationInputs.map((row) =>
      decodeRowResult(competingApplicationRowSchema, row)
    )
  );

  if (Result.isFailure(decodedCompetitors)) {
    return Result.fail(decodedCompetitors.failure);
  }

  const competingApplications = decodedCompetitors.success;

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

  const decodedCompetingOffers = Result.all(
    competingOfferInputs.map((row) =>
      decodeRowResult(competingOfferRowSchema, row)
    )
  );

  if (Result.isFailure(decodedCompetingOffers)) {
    return Result.fail(decodedCompetingOffers.failure);
  }

  const competingOffers = decodedCompetingOffers.success;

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

  const decodedExternalRequests = Result.all(
    externalRequestInputs.map((row) =>
      decodeRowResult(externalRequestSummaryRowSchema, row)
    )
  );

  if (Result.isFailure(decodedExternalRequests)) {
    return Result.fail(decodedExternalRequests.failure);
  }

  const externalRequests = decodedExternalRequests.success;

  return Result.succeed({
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
  } satisfies OfferAcceptancePreview);
};

const acceptanceFactsFor = async (
  tx: TransactionClient,
  input: { now: Date; offer: StudentOfferRecord; studentId: bigint }
) => {
  const { posting } = input.offer.application;
  const decodedPlacement = await ongoingPlacementFor(tx, input.studentId);

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  const existingPlacement = decodedPlacement.success;

  const freeSlots = await freeSlotsForPosting(
    tx,
    posting,
    input.now,
    input.offer.id
  );

  const decodedEnrollment = await activeEnrollmentFor(tx, input.studentId);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  const enrollment = decodedEnrollment.success;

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

  const decodedAdviserId = await resolveAdviserIdFor(tx, enrollment);

  if (Result.isFailure(decodedAdviserId)) {
    return Result.fail(decodedAdviserId.failure);
  }

  const adviserId = decodedAdviserId.success;

  const adviserInput =
    adviserId === null
      ? null
      : await tx.user.findUnique({
          select: { name: true },
          where: { id: adviserId },
        });

  const decodedAdviser =
    adviserInput === null
      ? Result.succeed(null)
      : decodeRowResult(adviserNameRowSchema, adviserInput);

  if (Result.isFailure(decodedAdviser)) {
    return Result.fail(decodedAdviser.failure);
  }

  const adviser = decodedAdviser.success;

  return Result.succeed({
    adviserId,
    adviserName: adviser?.name ?? null,
    enrollment,
    requiredHours,
  });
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
    events: ApplicationAuditEvent[];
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

  const decodedCompetitors = Result.all(
    competingApplicationInputs.map((row) =>
      decodeRowResult(competingApplicationRowSchema, row)
    )
  );

  if (Result.isFailure(decodedCompetitors)) {
    return Result.fail(decodedCompetitors.failure);
  }

  const competingApplications = decodedCompetitors.success;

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

  const decodedPendingOffers = Result.all(
    pendingCompetingOfferInputs.map((row) =>
      decodeRowResult(pendingCompetingOfferRowSchema, row)
    )
  );

  if (Result.isFailure(decodedPendingOffers)) {
    return Result.fail(decodedPendingOffers.failure);
  }

  const pendingCompetingOffers = decodedPendingOffers.success;

  if (pendingCompetingOffers.length > 0) {
    await tx.offer.updateMany({
      data: { respondedAt: input.now, status: "withdrawn" },
      where: {
        id: { in: pendingCompetingOffers.map((row) => row.id) },
        status: "pending",
      },
    });

    for (const pendingOffer of pendingCompetingOffers) {
      input.events.push({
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
      input.events.push({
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
    }
  }

  const cancelled = await cancelFutureInterviewsWithClient(tx, {
    actorId: input.actorId,
    actorRole: "student",
    applicationIds: competingIds,
    kind: "competing_closure",
    now: input.now,
    reason: "Another offer was accepted.",
  });

  input.events.push(...cancelled.auditEvents);

  return Result.succeed({
    competingApplications,
    interviewNotices: cancelled.cancellations,
    pendingCompetingOffers,
  });
};

const closeOutstandingExternalRequestsFor = async (
  tx: TransactionClient,
  input: {
    acceptedApplicationId: string;
    actorId: string;
    events: ApplicationAuditEvent[];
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

  const decodedRequests = Result.all(
    outstandingRequestInputs.map((row) =>
      decodeRowResult(outstandingExternalRequestRowSchema, row)
    )
  );

  if (Result.isFailure(decodedRequests)) {
    return Result.fail(decodedRequests.failure);
  }

  const outstandingRequests = decodedRequests.success;

  if (outstandingRequests.length === 0) {
    return Result.succeed(outstandingRequests);
  }

  await tx.externalPlacementRequest.updateMany({
    data: { decidedAt: input.now, status: "withdrawn" },
    where: {
      id: { in: outstandingRequests.map((row) => row.id) },
      status: { in: [...outstandingExternalRequestStatuses] },
    },
  });

  for (const request of outstandingRequests) {
    input.events.push({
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
  }

  return Result.succeed(outstandingRequests);
};

const lockedOfferPostingIdFor = async (
  tx: TransactionClient,
  ref: string,
  studentId: bigint
) => {
  const initialInput = await tx.offer.findFirst({
    select: {
      application: { select: { postingId: true, studentId: true } },
      id: true,
    },
    where: slugOrIdWhere(ref),
  });

  if (initialInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decodedInitial = decodeRowResult(
    offerStudentInitialRowSchema,
    initialInput
  );

  if (Result.isFailure(decodedInitial)) {
    return Result.fail(decodedInitial.failure);
  }

  const initial = decodedInitial.success;

  if (initial.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  await tx.$queryRaw`SELECT id FROM postings WHERE id = ${initial.application.postingId} FOR UPDATE`;

  return Result.succeed(initial.application.postingId);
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
    const auditEvents: ApplicationAuditEvent[] = [];

    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const decodedPostingId = await lockedOfferPostingIdFor(
      tx,
      input.offerId,
      studentId
    );

    if (Result.isFailure(decodedPostingId)) {
      return Result.fail(decodedPostingId.failure);
    }

    const postingCompany = await tx.posting.findUnique({
      select: { companyId: true },
      where: { id: decodedPostingId.success },
    });

    if (postingCompany !== null) {
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${postingCompany.companyId} FOR SHARE`;
    }

    const decodedOffer = await readOfferForStudent(
      tx,
      input.offerId,
      studentId
    );

    if (Result.isFailure(decodedOffer)) {
      return Result.fail(decodedOffer.failure);
    }

    const offer = decodedOffer.success;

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

    const decodedFacts = await acceptanceFactsFor(tx, {
      now: input.now,
      offer,
      studentId,
    });

    if (Result.isFailure(decodedFacts)) {
      return Result.fail(decodedFacts.failure);
    }

    const { adviserId, adviserName, enrollment, requiredHours } =
      decodedFacts.success;

    await acceptOfferRecords(tx, { now: input.now, offer });

    const applicationSlug = offer.application.slug;
    const companyName = posting.company.registeredName;
    const role = posting.positionTitle;

    const decodedCompetitors = await closeCompetingRecordsFor(tx, {
      acceptedApplicationId: applicationSlug,
      actorId: input.actor.userId,
      companySlug: posting.company.slug,
      events: auditEvents,
      excludeApplicationId: offer.applicationId,
      now: input.now,
      studentId,
    });

    if (Result.isFailure(decodedCompetitors)) {
      return Result.fail(decodedCompetitors.failure);
    }

    const { competingApplications, interviewNotices, pendingCompetingOffers } =
      decodedCompetitors.success;

    const decodedRequests = await closeOutstandingExternalRequestsFor(tx, {
      acceptedApplicationId: applicationSlug,
      actorId: input.actor.userId,
      events: auditEvents,
      now: input.now,
      studentId,
    });

    if (Result.isFailure(decodedRequests)) {
      return Result.fail(decodedRequests.failure);
    }

    const outstandingRequests = decodedRequests.success;

    const cohortSnapshot = await cohortSnapshotFor(
      tx,
      enrollment,
      requiredHours
    );

    const placement = await tx.placement.create({
      data: {
        adviserId,
        applicationId: offer.applicationId,
        companyId: posting.companyId,
        confirmedAt: input.now,
        creditCeilingHoursSnapshot: cohortSnapshot.creditCeilingHoursSnapshot,
        enrollmentId: enrollment.id,
        pefThresholdHoursSnapshot: cohortSnapshot.pefThresholdHoursSnapshot,
        positionTitle: posting.positionTitle,
        postingId: posting.id,
        programId: enrollment.programId,
        requiredHoursSnapshot: cohortSnapshot.requiredHoursSnapshot,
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

    auditEvents.push({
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
      auditEvents,
      confirmation,
      interviewNotices,
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "accepted",
      },
    };

    return Result.succeed(outcome);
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
    const auditEvents: ApplicationAuditEvent[] = [];

    await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

    const decodedOffer = await readOfferForStudent(
      tx,
      input.offerId,
      studentId
    );

    if (Result.isFailure(decodedOffer)) {
      return Result.fail(decodedOffer.failure);
    }

    const offer = decodedOffer.success;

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

    auditEvents.push({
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
      auditEvents,
      confirmation: null,
      interviewNotices: [],
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        slug: offer.slug,
        status: "declined",
      },
    };

    return Result.succeed(outcome);
  });
};
