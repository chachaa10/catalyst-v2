import { randomUUID } from "node:crypto";

import type { OfferStatus as DbOfferStatus } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type {
  ApplicationAuditEvent,
  OfferNoticeTarget,
} from "@core/modules/applications/application/ports/applications-ports";
import type {
  OfferAcceptanceConfirmation,
  OfferAcceptancePreview,
} from "@core/modules/applications/domain/application";
import {
  offerAcceptanceBlockedReasonsFor,
  offerAcceptanceProblemFor,
  offerResponseConflictFor,
} from "@core/modules/applications/domain/application-rules";
import { offerTargetSummaryFor } from "@core/modules/applications/domain/offer-policy";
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
import { cancelOfferReminderJobs } from "./offer-reminder-jobs";
import { parseOfferTerms } from "./offer-snapshots";
import {
  activeEnrollmentFor,
  cohortSnapshotFor,
  confirmedPlacementCountForBranch,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  outstandingExternalRequestStatuses,
  resolveAdviserIdFor,
  slugOrIdWhere,
  studentOfferWithPostingSelect,
  validPendingOfferCountForBranch,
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
  noticeTarget: OfferNoticeTarget | null;
  interviewNotices?: readonly CancelledInterviewNotice[];
  offer: {
    createdAt: Date;
    expiresAt: Date | null;
    previousOfferId: string | null;
    slug: string;
    status: DbOfferStatus;
    versionNo: number;
  };
}

const offerBranchIdsFor = (offer: StudentOfferRecord) => {
  const terms = parseOfferTerms(offer.termsSnapshot);

  const appliedBranchId =
    offer.appliedBranchId?.toString() ??
    offer.application.branchId?.toString() ??
    terms?.appliedBranchId ??
    null;

  const offeredBranchId =
    offer.offeredBranchId?.toString() ??
    terms?.offeredBranchId ??
    appliedBranchId;

  return { appliedBranchId, offeredBranchId };
};

const isAlternateOfferFor = (offer: StudentOfferRecord) => {
  const { appliedBranchId, offeredBranchId } = offerBranchIdsFor(offer);

  return (
    appliedBranchId !== null &&
    offeredBranchId !== null &&
    appliedBranchId !== offeredBranchId
  );
};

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

const offerPreviewLocationsFor = (
  offer: StudentOfferRecord,
  terms: ReturnType<typeof parseOfferTerms>
) => {
  const { posting } = offer.application;
  const { appliedBranchId, offeredBranchId } = offerBranchIdsFor(offer);

  const offeredBranch = posting.branches.find(
    (branch) => String(branch.id) === offeredBranchId
  );

  const appliedBranch = posting.branches.find(
    (branch) => String(branch.id) === appliedBranchId
  );

  return {
    alternateBranchConsentText: terms?.alternateBranchConsentText ?? null,
    appliedLocation:
      terms?.appliedLocation ??
      appliedBranch?.location.address ??
      posting.location,
    offeredLocation:
      terms?.offeredLocation ??
      offeredBranch?.location.address ??
      posting.location,
    requiresAlternateBranchConsent: isAlternateOfferFor(offer),
  };
};

const offerPreviewTargetSummaryFor = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  now: Date
) => {
  const { posting } = offer.application;
  const { offeredBranchId } = offerBranchIdsFor(offer);

  const offeredBranch = posting.branches.find(
    (branch) => String(branch.id) === offeredBranchId
  );

  const branchId = offeredBranch?.id ?? null;

  const confirmedPlacements = await confirmedPlacementCountForBranch(client, {
    branchId,
    postingId: posting.id,
  });

  const pendingOffers = await validPendingOfferCountForBranch(client, {
    branchId,
    excludeOfferId: offer.id,
    now,
    postingId: posting.id,
  });

  return offerTargetSummaryFor({
    confirmedPlacements,
    pendingOffers,
    target: posting.branchBased
      ? (offeredBranch?.target ?? 0)
      : posting.availableSlots,
  });
};

const competingApplicationsFor = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  studentId: bigint
) => {
  const rows = await client.application.findMany({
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

  return Result.all(
    rows.map((row) => decodeRowResult(competingApplicationRowSchema, row))
  );
};

const competingOffersFor = async (
  client: TransactionClient,
  applicationIds: readonly bigint[],
  now: Date
) => {
  const rows = await client.offer.findMany({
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
      applicationId: { in: [...applicationIds] },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      status: "pending",
    },
  });

  return Result.all(
    rows.map((row) => decodeRowResult(competingOfferRowSchema, row))
  );
};

const externalRequestSummariesFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const rows = await client.externalPlacementRequest.findMany({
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

  return Result.all(
    rows.map((row) => decodeRowResult(externalRequestSummaryRowSchema, row))
  );
};

export const buildOfferPreview = async (
  client: TransactionClient,
  offer: StudentOfferRecord,
  studentId: bigint,
  now: Date,
  recruitmentGate?: { readonly allowed: boolean; readonly code: string } | null
) => {
  const { posting } = offer.application;
  const terms = parseOfferTerms(offer.termsSnapshot);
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
  const targetSummary = await offerPreviewTargetSummaryFor(client, offer, now);
  const locations = offerPreviewLocationsFor(offer, terms);

  const blockedReasons = offerAcceptanceBlockedReasonsFor({
    applicationStatus: offer.application.status,
    enrollment,
    now,
    offerExpiresAt: offer.expiresAt,
    offerStatus: offer.status,
    ongoingPlacement: placement !== null,
    posting,
    recruitmentGate: recruitmentGate ?? null,
  });

  const decodedCompetitors = await competingApplicationsFor(
    client,
    offer,
    studentId
  );

  if (Result.isFailure(decodedCompetitors)) {
    return Result.fail(decodedCompetitors.failure);
  }

  const competingApplications = decodedCompetitors.success;

  const decodedCompetingOffers = await competingOffersFor(
    client,
    competingApplications.map((row) => row.id),
    now
  );

  if (Result.isFailure(decodedCompetingOffers)) {
    return Result.fail(decodedCompetingOffers.failure);
  }

  const competingOffers = decodedCompetingOffers.success;

  const decodedExternalRequests = await externalRequestSummariesFor(
    client,
    studentId
  );

  if (Result.isFailure(decodedExternalRequests)) {
    return Result.fail(decodedExternalRequests.failure);
  }

  const externalRequests = decodedExternalRequests.success;

  return Result.succeed({
    alternateBranchConsentText: locations.alternateBranchConsentText,
    appliedLocation: locations.appliedLocation,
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
    offeredLocation: locations.offeredLocation,
    outstandingExternalRequests: externalRequests.map((row) => ({
      companyName: row.company.registeredName,
      role: row.positionTitle,
      slug: row.slug,
      status: row.status,
    })),
    requiresAlternateBranchConsent: locations.requiresAlternateBranchConsent,
    targetSummary,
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

  const decodedEnrollment = await activeEnrollmentFor(tx, input.studentId);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  const enrollment = decodedEnrollment.success;

  const problem = offerAcceptanceProblemFor({
    applicationStatus: input.offer.application.status,
    enrollment,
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
  input: {
    acceptedBranchId: bigint | null;
    alternate: boolean;
    now: Date;
    offer: StudentOfferRecord;
  }
) => {
  const acceptedOffer = await tx.offer.updateMany({
    data: {
      acceptedBranchId: input.acceptedBranchId,
      alternateBranchConsentAt: input.alternate ? input.now : null,
      resolvedById: input.offer.application.studentId,
      respondedAt: input.now,
      status: "accepted",
    },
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
    const competingOfferIds = pendingCompetingOffers.map((row) => row.id);

    await tx.offer.updateMany({
      data: {
        respondedAt: input.now,
        resolvedById: input.studentId,
        status: "withdrawn",
        withdrawnReason: "Another offer was accepted",
      },
      where: {
        id: { in: competingOfferIds },
        status: "pending",
      },
    });

    await tx.offerExtensionRequest.updateMany({
      data: {
        decidedAt: input.now,
        decisionReason: "Another offer was accepted",
        status: "superseded",
      },
      where: {
        offerId: { in: competingOfferIds },
        status: "pending",
      },
    });

    await Promise.all(
      pendingCompetingOffers.map(async (pendingOffer) => {
        await cancelOfferReminderJobs(tx, pendingOffer.slug);
      })
    );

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

const acceptanceBranchFor = (
  offer: StudentOfferRecord,
  posting: StudentOfferRecord["application"]["posting"]
) => {
  const { appliedBranchId, offeredBranchId } = offerBranchIdsFor(offer);

  const offeredBranch = posting.branches.find(
    (branch) => String(branch.id) === offeredBranchId
  );

  const terms = parseOfferTerms(offer.termsSnapshot);

  const workLocation =
    terms?.offeredLocation ??
    offeredBranch?.location.address ??
    posting.location;

  return {
    acceptedBranchId: offeredBranch?.id ?? null,
    appliedBranchId,
    offeredBranchId,
    workLocation,
  };
};

const acceptStudentOfferInTransaction = async (
  tx: TransactionClient,
  studentId: bigint,
  input: {
    actor: Actor;
    alternateBranchAcknowledged?: boolean;
    now: Date;
    offerId: string;
  }
) => {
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

  const decodedOffer = await readOfferForStudent(tx, input.offerId, studentId);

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

  const alternate = isAlternateOfferFor(offer);

  if (alternate && input.alternateBranchAcknowledged !== true) {
    throw applicationValidationError("offer_alternate_branch_consent_required");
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

  const branch = acceptanceBranchFor(offer, posting);

  await acceptOfferRecords(tx, {
    acceptedBranchId: branch.acceptedBranchId,
    alternate,
    now: input.now,
    offer,
  });
  await cancelOfferReminderJobs(tx, offer.slug);
  await tx.offerExtensionRequest.updateMany({
    data: {
      decidedAt: input.now,
      decisionReason: "Offer accepted",
      status: "superseded",
    },
    where: { offerId: offer.id, status: "pending" },
  });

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

  const cohortSnapshot = await cohortSnapshotFor(tx, enrollment, requiredHours);

  const placement = await tx.placement.create({
    data: {
      adviserId,
      applicationId: offer.applicationId,
      branchId: branch.acceptedBranchId,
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
      workLocation: branch.workLocation,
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
      acceptedBranchId:
        branch.acceptedBranchId === null
          ? null
          : String(branch.acceptedBranchId),
      alternateBranchConsent: alternate,
      appliedBranchId: branch.appliedBranchId,
      competingApplicationsClosed: counts.competingApplicationsClosed,
      competingOffersWithdrawn: counts.competingOffersWithdrawn,
      externalRequestsClosed: counts.externalRequestsClosed,
      offeredBranchId: branch.offeredBranchId,
      placementId: placement.slug,
      postingId: posting.slug,
      workLocation: branch.workLocation,
    },
    outcome: "done",
    targetId: offer.slug,
    targetType: "offer",
  });

  const confirmation: OfferAcceptanceConfirmation = {
    acceptedBranchId:
      branch.acceptedBranchId === null ? null : String(branch.acceptedBranchId),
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
    workLocation: branch.workLocation,
  };

  const outcome: OfferMutationOutcome = {
    applicationSlug,
    auditEvents,
    confirmation,
    interviewNotices,
    noticeTarget: {
      applicationSlug,
      companyName,
      offerSlug: offer.slug,
      recipientEmail: offer.application.student.email,
      recipientUserId: String(offer.application.student.id),
      responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
      role,
    },
    offer: {
      createdAt: offer.createdAt,
      expiresAt: offer.expiresAt,
      previousOfferId: offer.previousOfferId?.toString() ?? null,
      slug: offer.slug,
      status: "accepted",
      versionNo: offer.versionNo,
    },
  };

  return Result.succeed(outcome);
};

export const acceptStudentOffer = async (
  db: DatabaseClient,
  input: {
    actor: Actor;
    alternateBranchAcknowledged?: boolean;
    now: Date;
    offerId: string;
  }
) => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(
    db,
    async (tx) => await acceptStudentOfferInTransaction(tx, studentId, input)
  );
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
      data: {
        declineReason: input.reason,
        resolvedById: studentId,
        respondedAt: input.now,
        status: "declined",
      },
      where: { id: offer.id, status: "pending" },
    });

    if (declined.count !== 1) {
      throw applicationConflictError("offer_already_answered");
    }

    await cancelOfferReminderJobs(tx, offer.slug);
    await tx.offerExtensionRequest.updateMany({
      data: {
        decidedAt: input.now,
        decisionReason: "Offer declined",
        status: "superseded",
      },
      where: { offerId: offer.id, status: "pending" },
    });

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
        declineReason: input.reason,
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
      noticeTarget: {
        applicationSlug: offer.application.slug,
        companyName: offer.application.posting.company.registeredName,
        offerSlug: offer.slug,
        recipientEmail: offer.application.student.email,
        recipientUserId: String(offer.application.student.id),
        responseDeadline: (offer.expiresAt ?? offer.createdAt).toISOString(),
        role: offer.application.posting.positionTitle,
      },
      interviewNotices: [],
      offer: {
        createdAt: offer.createdAt,
        expiresAt: offer.expiresAt,
        previousOfferId: offer.previousOfferId?.toString() ?? null,
        slug: offer.slug,
        status: "declined",
        versionNo: offer.versionNo,
      },
    };

    return Result.succeed(outcome);
  });
};
