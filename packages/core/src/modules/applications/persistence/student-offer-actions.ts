import { randomUUID } from "node:crypto";

import { and, or } from "@catalyst-v2/db";
import type { OfferStatus as DbOfferStatus } from "@catalyst-v2/db/enums";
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
import type { InternalPlacement } from "@core/modules/placements/placements.public";
import { confirmedPlacementCountForBranch } from "@core/modules/placements/placements.public";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result, Schema } from "effect";

import {
  adviserNameRowSchema,
  competingApplicationRowSchema,
  competingOfferRowSchema,
  externalRequestSummaryRowSchema,
  offerStudentInitialRowSchema,
  outstandingExternalRequestRowSchema,
  studentOfferRecordSchema,
} from "./application-row-schemas";
import { closeCompetingRecordsFor } from "./competing-records";
import type { CancelledInterviewNotice } from "./interview-rounds";
import { cancelOfferReminderJobs } from "./offer-reminder-jobs";
import { parseOfferTerms } from "./offer-snapshots";
import {
  activeEnrollmentFor,
  cohortSnapshotFor,
  ongoingApplicationStatuses,
  ongoingPlacementFor,
  outstandingExternalRequestStatuses,
  resolveAdviserIdFor,
  slugOrIdWhere,
  studentOfferFragment,
  validPendingOfferCountForBranch,
} from "./student-shared";
import type { StudentOfferRecord, TransactionClient } from "./student-shared";

const runWithClient = async <A>(
  client: TransactionClient,
  run: (tx: TransactionClient) => Promise<A>
) => await run(client);

export interface OfferMutationOutcome {
  placement?: InternalPlacement;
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
  const offerInput = await client.orm.public.Offer.with(
    studentOfferFragment(client)
  )
    .where(slugOrIdWhere(ref))
    .first();

  if (offerInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decoded = Schema.decodeUnknownResult(studentOfferRecordSchema)(
    offerInput
  );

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
  const now = new Date();

  const rows = await client.orm.public.Application.select(
    "id",
    "slug",
    "status"
  )
    .include("interviewRounds", (round) =>
      round
        .select("startsAt")
        .where({ cancelledAt: null })
        .where((x) => x.startsAt.gt(now))
        .orderBy((x) => x.startsAt.asc())
    )
    .include("posting", (posting) =>
      posting
        .select("positionTitle")
        .include("company", (company) => company.select("registeredName"))
    )
    .where((x) => x.id.neq(offer.applicationId))
    .where((x) => x.status.in([...ongoingApplicationStatuses]))
    .where({ studentId })
    .orderBy((x) => x.appliedAt.desc())
    .all();

  return Result.all(
    rows.map((row) =>
      Result.map(
        Schema.decodeUnknownResult(competingApplicationRowSchema)(row),
        (decoded) => ({
          ...decoded,
          interviews: row.interviewRounds.map((round) =>
            round.startsAt.toISOString()
          ),
        })
      )
    )
  );
};

const competingOffersFor = async (
  client: TransactionClient,
  applicationIds: readonly bigint[],
  now: Date
) => {
  const rows = await client.orm.public.Offer.select("expiresAt", "slug")
    .include("application", (application) =>
      application.include("posting", (posting) =>
        posting
          .select("positionTitle")
          .include("company", (company) => company.select("registeredName"))
      )
    )
    .where((x) => x.applicationId.in([...applicationIds]))
    .where((x) => or(x.expiresAt.isNull(), x.expiresAt.gt(now)))
    .where({ status: "pending" })
    .orderBy((x) => x.expiresAt.asc())
    .all();

  return Result.all(
    rows.map((row) => Schema.decodeUnknownResult(competingOfferRowSchema)(row))
  );
};

const externalRequestSummariesFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const rows = await client.orm.public.ExternalPlacementRequest.select(
    "positionTitle",
    "slug",
    "status"
  )
    .include("company", (company) => company.select("registeredName"))
    .where((x) => x.status.in([...outstandingExternalRequestStatuses]))
    .where({ studentId })
    .orderBy((x) => x.createdAt.desc())
    .all();

  return Result.all(
    rows.map((row) =>
      Schema.decodeUnknownResult(externalRequestSummaryRowSchema)(row)
    )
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

  const decodedEnrollment = await activeEnrollmentFor(
    client,
    studentId,
    offer.application.enrollmentId
  );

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
      interviews: row.interviews,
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

  const decodedEnrollment = await activeEnrollmentFor(
    tx,
    input.studentId,
    input.offer.application.enrollmentId
  );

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

  if (
    enrollment === null ||
    (input.offer.application.enrollmentId !== null &&
      input.offer.application.enrollmentId !== enrollment.id)
  ) {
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
      : await tx.orm.public.User.select("name")
          .where({ id: adviserId })
          .first();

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
  const acceptedOffer = await tx.orm.public.Offer.where({
    id: input.offer.id,
    status: "pending",
  }).updateAndCount({
    acceptedBranchId: input.acceptedBranchId,
    alternateBranchConsentAt: input.alternate ? input.now : null,
    resolvedById: input.offer.application.studentId,
    respondedAt: input.now,
    status: "accepted",
  });

  if (acceptedOffer !== 1) {
    throw applicationConflictError("offer_already_answered");
  }

  const acceptedApplication = await tx.orm.public.Application.where({
    id: input.offer.applicationId,
    status: "offered",
  }).updateAndCount({ decidedAt: input.now, status: "offer_accepted" });

  if (acceptedApplication !== 1) {
    throw applicationConflictError("application_no_longer_open");
  }
};

const outstandingExternalRequestsFor = async (
  tx: TransactionClient,
  input: {
    acceptedApplicationId: string;
    actorId: string;
    events: ApplicationAuditEvent[];
    now: Date;
    studentId: bigint;
  }
) => {
  const outstandingRequestInputs =
    await tx.orm.public.ExternalPlacementRequest.select(
      "id",
      "positionTitle",
      "slug",
      "status"
    )
      .include("company", (company) => company.select("registeredName"))
      .where((x) => x.status.in([...outstandingExternalRequestStatuses]))
      .where({ studentId: input.studentId })
      .orderBy((x) => x.createdAt.desc())
      .all();

  const decodedRequests = Result.all(
    outstandingRequestInputs.map((row) =>
      Schema.decodeUnknownResult(outstandingExternalRequestRowSchema)(row)
    )
  );

  if (Result.isFailure(decodedRequests)) {
    return Result.fail(decodedRequests.failure);
  }

  const outstandingRequests = decodedRequests.success;

  if (outstandingRequests.length === 0) {
    return Result.succeed(outstandingRequests);
  }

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
  const initialInput = await tx.orm.public.Offer.select("id")
    .include("application", (application) =>
      application.select("postingId", "studentId")
    )
    .where(slugOrIdWhere(ref))
    .where((x) =>
      x.application.some((application) =>
        and(
          application.studentId.eq(studentId),
          application.student.some((student) =>
            and(
              student.role.eq("student"),
              student.status.eq("active"),
              student.banned.eq(false),
              student.archivedAt.isNull()
            )
          )
        )
      )
    )
    .first();

  if (initialInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decodedInitial = Schema.decodeUnknownResult(
    offerStudentInitialRowSchema
  )(initialInput);

  if (Result.isFailure(decodedInitial)) {
    return Result.fail(decodedInitial.failure);
  }

  const initial = decodedInitial.success;

  if (initial.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  await tx.orm.public.Posting.where({
    id: initial.application.postingId,
  })
    .forUpdate()
    .first();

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

  await tx.orm.public.User.where({ id: studentId }).forUpdate().first();

  const decodedPostingId = await lockedOfferPostingIdFor(
    tx,
    input.offerId,
    studentId
  );

  if (Result.isFailure(decodedPostingId)) {
    return Result.fail(decodedPostingId.failure);
  }

  const postingCompany = await tx.orm.public.Posting.select("companyId")
    .where({ id: decodedPostingId.success })
    .first();

  if (postingCompany !== null) {
    await tx.orm.public.Company.where({ id: postingCompany.companyId })
      .forShare()
      .first();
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
  await tx.orm.public.OfferExtensionRequest.where({
    offerId: offer.id,
    status: "pending",
  }).updateAndCount({
    decidedAt: input.now,
    decisionReason: "Offer accepted",
    status: "superseded",
  });

  const applicationSlug = offer.application.slug;
  const companyName = posting.company.registeredName;
  const role = posting.positionTitle;

  const decodedCompetitors = await closeCompetingRecordsFor(tx, {
    actorId: input.actor.userId,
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

  const decodedRequests = await outstandingExternalRequestsFor(tx, {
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

  const terms = parseOfferTerms(offer.termsSnapshot);

  const placement = {
    adviserId,
    applicationId: offer.applicationId,
    branchId: branch.acceptedBranchId,
    companyId: posting.companyId,
    confirmedAt: input.now,
    creditCeilingHoursSnapshot: cohortSnapshot.creditCeilingHoursSnapshot,
    enrollmentId: enrollment.id,
    pefThresholdHoursSnapshot: cohortSnapshot.pefThresholdHoursSnapshot,
    positionTitle: terms?.role ?? posting.positionTitle,
    postingId: posting.id,
    programId: enrollment.programId,
    requiredHoursSnapshot: cohortSnapshot.requiredHoursSnapshot,
    schedule: terms === null ? posting.schedule : terms.schedule,
    sectionId: enrollment.sectionId,
    slug: randomUUID(),

    studentId,
    workArrangement: posting.workArrangement,
    workLocation: branch.workLocation,
  } satisfies InternalPlacement;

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
    requiredHoursSnapshot: cohortSnapshot.requiredHoursSnapshot,
    role,
    workLocation: branch.workLocation,
  };

  const outcome: OfferMutationOutcome = {
    applicationSlug,
    auditEvents,
    confirmation,
    placement,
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
  db: TransactionClient,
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
  db: TransactionClient,
  input: { actor: Actor; now: Date; offerId: string; reason: string | null }
) => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  return await runWithClient(db, async (tx) => {
    const auditEvents: ApplicationAuditEvent[] = [];

    await tx.orm.public.User.where({ id: studentId }).forUpdate().first();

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

    const declined = await tx.orm.public.Offer.where({
      id: offer.id,
      status: "pending",
    }).updateAndCount({
      declineReason: input.reason,
      resolvedById: studentId,
      respondedAt: input.now,
      status: "declined",
    });

    if (declined !== 1) {
      throw applicationConflictError("offer_already_answered");
    }

    await cancelOfferReminderJobs(tx, offer.slug);
    await tx.orm.public.OfferExtensionRequest.where({
      offerId: offer.id,
      status: "pending",
    }).updateAndCount({
      decidedAt: input.now,
      decisionReason: "Offer declined",
      status: "superseded",
    });

    const applicationUpdate = await tx.orm.public.Application.where({
      id: offer.applicationId,
      status: "offered",
    }).updateAndCount({ status: "offer_declined" });

    if (applicationUpdate !== 1) {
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
