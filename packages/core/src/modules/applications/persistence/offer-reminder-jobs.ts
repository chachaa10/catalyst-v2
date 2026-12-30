import {
  offerReminderJobKey,
  offerReminderJobPrefix,
  offerReminderSchedule,
} from "@core/modules/applications/domain/offer-policy";

import type { TransactionClient } from "./student-shared";

const inactiveReminderStatuses = ["pending", "retry", "failed"] as const;

export const cancelOfferReminderJobs = async (
  tx: TransactionClient,
  offerSlug: string
) => {
  await tx.orm.public.Job.where((job) =>
    job.idempotencyKey.like(`${offerReminderJobPrefix(offerSlug)}%`)
  )
    .where((job) => job.status.in([...inactiveReminderStatuses]))
    .deleteAndCount();
};

export const scheduleOfferReminders = async (
  tx: TransactionClient,
  input: {
    applicationSlug: string;
    companyName: string;
    deadline: Date;
    now: Date;
    offerId: bigint;
    offerSlug: string;
    recipientEmail: string;
    role: string;
  }
) => {
  await cancelOfferReminderJobs(tx, input.offerSlug);

  const schedule = offerReminderSchedule(input.deadline, input.now);

  await Promise.all(
    schedule.map(async (reminder) => {
      const key = offerReminderJobKey({
        deadline: input.deadline,
        kind: reminder.kind,
        offerSlug: input.offerSlug,
      });

      await tx.orm.public.Job.upsert({
        create: {
          idempotencyKey: key,
          jobType: "offer_reminder",
          nextAttemptAt: reminder.runAt,
          payload: {
            applicationSlug: input.applicationSlug,
            companyName: input.companyName,
            deadline: input.deadline.toISOString(),
            kind: reminder.kind,
            offerSlug: input.offerSlug,
            recipientEmail: input.recipientEmail,
            role: input.role,
          },
          status: "pending",
          subjectId: input.offerId,
          subjectSlug: input.offerSlug,
          subjectType: "offer",
        },
        update: {
          completedAt: null,
          lastError: null,
          leaseExpiresAt: null,
          nextAttemptAt: reminder.runAt,
          status: "pending",
        },
        conflictOn: ["idempotencyKey"],
      });
    })
  );
};
