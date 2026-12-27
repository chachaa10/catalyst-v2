import {
  queueRepresentativeNotice,
  representativeNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import { DateTime, Effect } from "effect";

import { internshipDatabaseError } from "./internship-errors";
import { recordInternshipAudits } from "./internship-events";
import { InternshipsRepository } from "./ports/internships-repository";
import { inInternshipTransaction } from "./transaction";

export const runPostingDeadlineJobs = Effect.fn(
  "internships.runPostingDeadlineJobs"
)(function* runPostingDeadlineJobs(input: { now?: Date }) {
  const now = input.now ?? (yield* DateTime.nowAsDate);
  const repository = yield* InternshipsRepository;
  const jobs = yield* repository.listDueDeadlineJobs(now);

  const process = (job: (typeof jobs)[number]) =>
    inInternshipTransaction(
      "could_not_close_the_posting",
      Effect.gen(function* processDeadlineJob() {
        const outcome = yield* repository.processDeadlineJob({ ...job, now });

        if (outcome === null) {
          return "skipped" as const;
        }

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_close_the_posting"
        );

        yield* Effect.forEach(
          outcome.recipients,
          (recipient) =>
            queueRepresentativeNotice({
              availableAt: now,
              dedupeKey: `posting-deadline:${job.id}:${recipient.userId}`,
              recipient,
              relatedId: outcome.postingId,
              relatedType: "posting",
              template: representativeNoticeTemplates.postingDeadline,
              variables: { body: outcome.message, title: outcome.title },
            }).pipe(
              Effect.mapError((cause) =>
                internshipDatabaseError("could_not_close_the_posting", cause)
              )
            ),
          { discard: true }
        );

        return "processed" as const;
      })
    );

  return yield* Effect.forEach(jobs, process, { concurrency: 1 });
});

export const recordBranchConfirmation = Effect.fn(
  "internships.recordBranchConfirmation"
)(function* recordBranchConfirmation(input: {
  branchId: bigint | null;
  postingId: bigint;
  confirmedAt: Date;
  count: number;
}) {
  if (input.branchId !== null) {
    const repository = yield* InternshipsRepository;
    yield* repository.recordTarget({ ...input, branchId: input.branchId });
  }
});
