import type { ApplicationStatus as DbApplicationStatus } from "@catalyst-v2/db/generated";
import type { ApplicationAuditEvent } from "@core/modules/applications/application/ports/applications-ports";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result } from "effect";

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
      id: { not: input.excludeApplicationId ?? 0n },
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
        withdrawnReason:
          "This student is no longer available for this internship.",
      },
      where: {
        id: { in: competingOfferIds },
        status: "pending",
      },
    });

    await tx.offerExtensionRequest.updateMany({
      data: {
        decidedAt: input.now,
        decisionReason:
          "This student is no longer available for this internship.",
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
