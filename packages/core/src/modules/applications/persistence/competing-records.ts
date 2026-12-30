import type { ApplicationStatus as DbApplicationStatus } from "@catalyst-v2/db/enums";
import type { ApplicationAuditEvent } from "@core/modules/applications/application/ports/applications-ports";
import { Schema, Result } from "effect";

import {
  competingApplicationRowSchema,
  pendingCompetingOfferRowSchema,
} from "./application-row-schemas";
import { cancelFutureInterviewsWithClient } from "./interview-rounds";
import { cancelOfferReminderJobs } from "./offer-reminder-jobs";
import type { TransactionClient } from "./student-shared";

export const ongoingApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

export const closeCompetingRecordsFor = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    events: ApplicationAuditEvent[];
    excludeApplicationId?: bigint;
    now: Date;
    studentId: bigint;
  }
) => {
  const competingApplicationInputs = await tx.orm.public.Application.select(
    "id",
    "slug",
    "status"
  )
    .include("posting", (posting) =>
      posting
        .select("positionTitle")
        .include("company", (company) => company.select("registeredName"))
    )
    .where((x) => x.id.neq(input.excludeApplicationId ?? 0n))
    .where((x) => x.status.in([...ongoingApplicationStatuses]))
    .where({ studentId: input.studentId })
    .orderBy((x) => x.appliedAt.desc())
    .all();

  const decodedCompetitors = Result.all(
    competingApplicationInputs.map((row) =>
      Schema.decodeUnknownResult(competingApplicationRowSchema)(row)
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
      : await tx.orm.public.Offer.select("id", "slug")
          .include("application", (application) =>
            application
              .select("slug")
              .include("posting", (posting) =>
                posting
                  .select("positionTitle")
                  .include("company", (company) =>
                    company.select("registeredName")
                  )
              )
          )
          .where((x) => x.applicationId.in(competingIds))
          .where({ status: "pending" })
          .all();

  const decodedPendingOffers = Result.all(
    pendingCompetingOfferInputs.map((row) =>
      Schema.decodeUnknownResult(pendingCompetingOfferRowSchema)(row)
    )
  );

  if (Result.isFailure(decodedPendingOffers)) {
    return Result.fail(decodedPendingOffers.failure);
  }

  const pendingCompetingOffers = decodedPendingOffers.success;

  if (pendingCompetingOffers.length > 0) {
    const competingOfferIds = pendingCompetingOffers.map((row) => row.id);

    await tx.orm.public.Offer.where((x) => x.id.in(competingOfferIds))
      .where({ status: "pending" })
      .updateAndCount({
        respondedAt: input.now,
        resolvedById: input.studentId,
        status: "withdrawn",
        withdrawnReason:
          "This student is no longer available for this internship.",
      });

    await tx.orm.public.OfferExtensionRequest.where((x) =>
      x.offerId.in(competingOfferIds)
    )
      .where({ status: "pending" })
      .updateAndCount({
        decidedAt: input.now,
        decisionReason:
          "This student is no longer available for this internship.",
        status: "superseded",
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
          applicationId: pendingOffer.application.slug,
        },
        outcome: "done",
        reason: "This student is no longer available for this internship.",
        targetId: pendingOffer.slug,
        targetType: "offer",
      });
    }
  }

  if (competingApplications.length > 0) {
    await tx.orm.public.Application.where((x) => x.id.in(competingIds))
      .where((x) => x.status.in([...ongoingApplicationStatuses]))
      .updateAndCount({ decidedAt: input.now, status: "closed" });

    for (const competing of competingApplications) {
      input.events.push({
        action: "application.closed",
        actorId: input.actorId,
        actorRole: "student",
        metadata: {
          previousStatus: competing.status,
        },
        outcome: "done",
        reason: "This student is no longer available for this internship.",
        targetId: competing.slug,
        targetType: "application",
      });
    }
  }

  const cancelledResult = await cancelFutureInterviewsWithClient(tx, {
    actorId: input.actorId,
    actorRole: "student",
    applicationIds: competingIds,
    kind: "competing_closure",
    now: input.now,
    reason: "This student is no longer available for this internship.",
  });

  if (Result.isFailure(cancelledResult)) {
    return Result.fail(cancelledResult.failure);
  }

  const cancelled = cancelledResult.success;

  input.events.push(...cancelled.auditEvents);

  return Result.succeed({
    competingApplications,
    interviewNotices: cancelled.cancellations,
    pendingCompetingOffers,
  });
};
