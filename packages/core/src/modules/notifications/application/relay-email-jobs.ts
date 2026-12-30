import {
  renderNoticeBody,
  renderNoticeSubject,
} from "@core/modules/notifications/domain/notification";
import { emailMaxAttempts } from "@core/shared/email-queue";
import { Effect, Option, Schema } from "effect";

import { emailQueueRetryDecision, EmailQueue } from "./email-queue";
import type { EmailQueueServiceContract } from "./email-queue";
import type { EmailQueueJobRecord } from "./ports/email-queue-repository";
import { NoticeMailer, deliveryFailureText } from "./ports/notice-mailer";
import type {
  NoticeMailerContract,
  NoticeMessage,
} from "./ports/notice-mailer";
import { inNotificationTransaction } from "./transaction";

export interface EmailJobSendResult {
  readonly failed: number;
  readonly sent: number;
}

const emailJobLimit = 50;
const reasonMaxLength = 200;
const quotaPattern = /quota|daily.?limit|rate.?limit|sending.?limit/iu;
const excludedSubjectTypes = ["activation", "notification"] as const;

const payloadSchema = Schema.Struct({
  body: Schema.optional(Schema.String),
  code: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
  recipientEmail: Schema.optional(Schema.String),
  subject: Schema.optional(Schema.String),
  template: Schema.optional(Schema.String),
  temporaryPassword: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  to: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  variables: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

type EmailJobPayload = Schema.Schema.Type<typeof payloadSchema>;

const emptyPayload: EmailJobPayload = {};

interface RelayClaimDraft {
  dailyLimit?: number;
  excludeSubjectTypes: readonly string[];
  limit: number;
  maxAttempts: number;
  now: Date;
}

const payloadOf = (job: EmailQueueJobRecord) => {
  const decoded = Schema.decodeUnknownOption(payloadSchema)(job.payload);

  return Option.isSome(decoded) ? decoded.value : emptyPayload;
};

const present = (value: string | undefined): value is string =>
  value !== undefined && value !== "";

const fallbackLines = (payload: EmailJobPayload) => {
  const variables = payload.variables ?? {};

  const temporaryPassword =
    payload.temporaryPassword ?? variables["temporaryPassword"];

  const code = payload.code ?? variables["code"];
  const url = payload.url ?? variables["url"];
  const lines: string[] = [];

  if (present(temporaryPassword)) {
    lines.push(
      `Use this temporary password to sign in: ${temporaryPassword}. Choose a new password after you sign in.`
    );
  }

  if (present(code)) {
    lines.push(
      `Your Catalyst OJT verification code is ${code}. It expires in 5 minutes.`
    );
  }

  if (present(url)) {
    lines.push(`Open this link to continue: ${url}`);
  }

  return lines;
};

const textOfPayload = (job: EmailQueueJobRecord, payload: EmailJobPayload) => {
  const direct = payload.text ?? payload.body;

  if (present(direct) && direct.trim() !== "") {
    return direct;
  }

  const lines = fallbackLines(payload);

  if (lines.length > 0) {
    return lines.join("\n\n");
  }

  if (present(payload.template)) {
    return renderNoticeBody(payload.template, payload.variables ?? {});
  }

  if (
    job.subjectType === "assisted_recovery" ||
    job.subjectType === "recovery"
  ) {
    return "A temporary recovery password was issued for your account.";
  }

  return "";
};

const subjectOfPayload = (
  job: EmailQueueJobRecord,
  payload: EmailJobPayload
) => {
  const direct = payload.subject ?? payload.title;

  if (direct !== undefined && direct.trim() !== "") {
    return direct;
  }

  if (payload.template !== undefined && payload.template !== "") {
    return renderNoticeSubject(payload.template, payload.variables ?? {});
  }

  if (
    job.subjectType === "assisted_recovery" ||
    job.subjectType === "recovery"
  ) {
    return "Your Catalyst OJT recovery password";
  }

  if (job.subjectType === "otp" || job.subjectType === "authentication") {
    return "Your Catalyst OJT verification code";
  }

  return "Catalyst OJT notice";
};

const messageOf = (job: EmailQueueJobRecord) => {
  const payload = payloadOf(job);

  const to = (
    payload.recipientEmail ??
    payload.email ??
    payload.to ??
    ""
  ).trim();

  const text = textOfPayload(job, payload);

  if (to === "") {
    return { error: "recipient email missing", message: null };
  }

  if (text.trim() === "") {
    return { error: "email body missing", message: null };
  }

  const message: NoticeMessage = {
    subject: subjectOfPayload(job, payload),
    text,
    to,
  };

  return {
    error: null,
    message: {
      idempotencyKey: job.idempotencyKey ?? `email-job:${String(job.id)}`,
      message,
    },
  };
};

const outcomeOfSend = (
  mailer: NoticeMailerContract,
  idempotencyKey: string,
  message: NoticeMessage
) =>
  mailer.send(message, { idempotencyKey }).pipe(
    Effect.match({
      onFailure: (error) => {
        const detail = deliveryFailureText(error);

        const quota =
          error.reason === "mail_quota_exceeded" || quotaPattern.test(detail);

        return {
          error: detail.slice(0, reasonMaxLength),
          ok: false as const,
          quota,
          transient: error.transient,
        };
      },
      onSuccess: () => ({ ok: true as const }),
    })
  );

const recordOutcome = (
  queue: EmailQueueServiceContract,
  job: EmailQueueJobRecord,
  leaseExpiresAt: Date,
  now: Date,
  input: {
    error?: string;
    nextAttemptAt?: Date | null;
    status: "completed" | "failed" | "retry";
  }
) =>
  inNotificationTransaction(
    "record_notice_delivery",
    queue.recordOutcome({
      jobId: job.id,
      lastError: input.error ?? null,
      leaseExpiresAt,
      nextAttemptAt: input.nextAttemptAt ?? null,
      now,
      releaseLease: input.status === "completed",
      status: input.status,
    })
  );

const handleFailure = (
  queue: EmailQueueServiceContract,
  job: EmailQueueJobRecord,
  leaseExpiresAt: Date,
  now: Date,
  outcome: {
    error: string;
    quota: boolean;
    transient: boolean;
  }
) => {
  let retryOutcome: "failed" | "quota" | "transient" = "failed";

  if (outcome.quota) {
    retryOutcome = "quota";
  } else if (outcome.transient) {
    retryOutcome = "transient";
  }

  const decision = emailQueueRetryDecision({
    attempt: job.attempts,
    maxAttempts: emailMaxAttempts,
    now,
    outcome: retryOutcome,
    retryClass: "notice",
  });

  return recordOutcome(queue, job, leaseExpiresAt, now, {
    error: outcome.quota ? "quota" : outcome.error,
    nextAttemptAt: decision.nextAttemptAt,
    status: decision.status,
  });
};

const prepareDelivery = Effect.fn("notifications.prepareDelivery")(
  function* prepareDelivery(
    queue: EmailQueueServiceContract,
    job: EmailQueueJobRecord,
    now: Date
  ) {
    if (job.idempotencyKey?.startsWith("interview-reminder:") !== true) {
      return messageOf(job);
    }

    const address = yield* inNotificationTransaction(
      "record_notice_delivery",
      queue.prepareInterviewReminder(job, now)
    );

    if (address === null) {
      return null;
    }

    return messageOf({
      ...job,
      payload: { ...payloadOf(job), recipientEmail: address },
    });
  }
);

const relayClaim = (input: {
  dailyLimit?: number;
  limit?: number;
  now: Date;
}) => {
  const { now } = input;

  const claimInput: RelayClaimDraft = {
    excludeSubjectTypes: excludedSubjectTypes,
    limit: Math.min(Math.max(input.limit ?? emailJobLimit, 1), emailJobLimit),
    maxAttempts: emailMaxAttempts,
    now,
  };

  if (input.dailyLimit !== undefined) {
    claimInput.dailyLimit = input.dailyLimit;
  }

  return claimInput;
};

export const relayEmailJobs = Effect.fn("notifications.relayEmailJobs")(
  function* relayEmailJobs(input: {
    dailyLimit?: number;
    limit?: number;
    now: Date;
  }) {
    const queue = yield* EmailQueue;
    const mailer = yield* NoticeMailer;
    const { now } = input;

    const jobs = yield* inNotificationTransaction(
      "read_notice_queue",
      queue.claimDueJobs(relayClaim(input))
    );

    let sent = 0;
    let failed = 0;

    for (const [index, job] of jobs.entries()) {
      const { leaseExpiresAt } = job;

      if (leaseExpiresAt === null) {
        continue;
      }

      const prepared = yield* prepareDelivery(queue, job, now);

      if (prepared === null) {
        yield* recordOutcome(queue, job, leaseExpiresAt, now, {
          status: "completed",
        });
        continue;
      }

      if (prepared.message === null) {
        yield* recordOutcome(queue, job, leaseExpiresAt, now, {
          error: prepared.error,
          status: "failed",
        });
        failed += 1;
        continue;
      }

      const outcome = yield* outcomeOfSend(
        mailer,
        prepared.message.idempotencyKey,
        prepared.message.message
      );

      if (outcome.ok) {
        yield* recordOutcome(queue, job, leaseExpiresAt, now, {
          status: "completed",
        });
        sent += 1;
        continue;
      }

      yield* handleFailure(queue, job, leaseExpiresAt, now, outcome);

      if (outcome.quota) {
        const remainingIds = jobs
          .slice(index + 1)
          .map((remainingJob) => remainingJob.id);

        if (remainingIds.length > 0) {
          yield* inNotificationTransaction(
            "record_notice_delivery",
            queue.releaseClaimed({
              ids: remainingIds,
              leaseExpiresAt,
              now,
            })
          );
        }

        failed += 1;
        break;
      }

      failed += 1;
    }

    return { failed, sent } satisfies EmailJobSendResult;
  }
);
