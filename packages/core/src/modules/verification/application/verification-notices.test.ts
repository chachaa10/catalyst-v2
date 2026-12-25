import type { Database } from "@catalyst-v2/db";
import {
  NoticeOutboxRepository,
  notificationDatabaseError,
  noticeContentOf,
} from "@core/modules/notifications/notifications.public";
import type { NoticeOutboxRepositoryContract } from "@core/modules/notifications/notifications.public";
import type {
  VerificationNoticeEvent,
  VerificationNoticeRecipient,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  assignedReviewNotice,
  automaticReleaseNotice,
  decisionNotice,
  inactivityReminderNotice,
  interviewCancelledNotice,
  queueVerificationNotice,
  queueVerificationNotices,
  resubmissionNotice,
  vacancyNotice,
} from "@core/modules/verification/application/verification-notices";
import { DatabaseService } from "@core/shared/database";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const fakeDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(
    (value): value is Database => typeof value === "object" && value !== null
  )
)({});

const activeTransaction = TransactionService.of({
  active: true,
  db: fakeDatabase,
});

const databaseService = DatabaseService.of({ db: fakeDatabase });

const recipient = (role: string, id: string) =>
  ({
    email: `${role}-${id}@test.local`,
    id,
    role,
  }) satisfies VerificationNoticeRecipient;

const unusedOutbox = {
  claimOutboxEvents: () => Effect.die("unexpected outbox claim"),
  completeOutboxEvent: () => Effect.die("unexpected outbox completion"),
  createNotification: () => Effect.die("unexpected notice creation"),
  enqueueTransactionalEmail: () => Effect.die("unexpected transactional email"),
  recordDelivery: () => Effect.die("unexpected delivery record"),
  retryNotification: () => Effect.die("unexpected notice retry"),
} satisfies Omit<NoticeOutboxRepositoryContract, "enqueueNotice">;

const runWithOutbox = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    NoticeOutboxRepository | TransactionService | DatabaseService
  >,
  outbox: NoticeOutboxRepositoryContract
) =>
  effect.pipe(
    Effect.provideService(NoticeOutboxRepository, outbox),
    Effect.provideService(TransactionService, activeTransaction),
    Effect.provideService(DatabaseService, databaseService)
  );

const runQueued = async (
  events: readonly VerificationNoticeEvent[],
  outbox: NoticeOutboxRepositoryContract
) => {
  await Effect.runPromise(
    runWithOutbox(
      queueVerificationNotices(events, "could_not_complete_the_action"),
      outbox
    )
  );
};

describe("verification notice builders", () => {
  it("builds stable dedupe keys and default variables for decisions", () => {
    const student = recipient("student", "7");

    const first = decisionNotice({
      companyName: "Acme",
      recipient: student,
      reference: "REG-1",
    });

    const second = decisionNotice({
      companyName: "Acme",
      recipient: student,
      reference: "REG-1",
    });

    expect(first).toStrictEqual(second);
    expect(first).toMatchObject({
      external: false,
      kind: "decision",
      relatedId: "REG-1",
      relatedType: "verification_request",
      title: "REG-1",
    });
    expect(first.variables).toMatchObject({
      company: "Acme",
      reference: "REG-1",
      title: "REG-1",
    });
    expect(
      first.dedupeKey?.startsWith("verification-decision-REG-1-7-")
    ).toBeTruthy();
  });

  it("keeps explicit dedupe keys within the notification slug limit", () => {
    const event = vacancyNotice({
      dedupeKey: "x".repeat(220),
      recipient: recipient("student", "9"),
      reference: "APP-1",
    });

    expect(event.dedupeKey?.startsWith("verification-")).toBeTruthy();
    expect((event.dedupeKey ?? "").length).toBeLessThanOrEqual(160);
  });
});

const expectedTypeFor = (template: string) => {
  if (template === "student_external_host_notice") {
    return "external_placement";
  }

  if (
    template === "student_vacancy_notice" ||
    template === "student_interview_cancelled"
  ) {
    return "application";
  }

  return "company_verification";
};

describe("verification notice template mapping", () => {
  const cases = [
    {
      event: decisionNotice({
        dedupeKey: "case-student-decision",
        recipient: recipient("student", "1"),
        reference: "REG-1",
      }),
      template: "student_verification_decision",
    },
    {
      event: resubmissionNotice({
        dedupeKey: "case-student-resubmission",
        recipient: recipient("student", "1"),
        reference: "REG-1",
      }),
      template: "student_verification_resubmission",
    },
    {
      event: vacancyNotice({
        dedupeKey: "case-student-vacancy",
        recipient: recipient("student", "1"),
        reference: "APP-1",
      }),
      template: "student_vacancy_notice",
    },
    {
      event: interviewCancelledNotice({
        companyName: "Acme",
        dedupeKey: "case-interview",
        recipient: recipient("student", "1"),
        reference: "APP-1",
        role: "Developer",
      }),
      template: "student_interview_cancelled",
    },
    {
      event: decisionNotice({
        dedupeKey: "case-external-decision",
        external: true,
        recipient: recipient("student", "1"),
        reference: "EXT-1",
      }),
      template: "student_external_host_notice",
    },
    {
      event: decisionNotice({
        dedupeKey: "case-representative-decision",
        recipient: recipient("company_representative", "2"),
        reference: "AUT-1",
      }),
      template: "representative_verification_decision",
    },
    {
      event: resubmissionNotice({
        dedupeKey: "case-representative-resubmission",
        recipient: recipient("company_representative", "2"),
        reference: "AUT-1",
      }),
      template: "representative_verification_resubmission",
    },
    {
      event: assignedReviewNotice({
        dedupeKey: "case-assigned",
        recipient: recipient("auditor", "3"),
        reference: "REG-2",
      }),
      template: "admin_verification_assigned",
    },
    {
      event: resubmissionNotice({
        dedupeKey: "case-auditor-resubmission",
        recipient: recipient("auditor", "3"),
        reference: "REG-2",
      }),
      template: "admin_verification_resubmission",
    },
    {
      event: inactivityReminderNotice({
        dedupeKey: "case-reminder",
        recipient: recipient("auditor", "3"),
        reference: "REG-2",
      }),
      template: "admin_verification_reminder",
    },
    {
      event: automaticReleaseNotice({
        dedupeKey: "case-release",
        recipient: recipient("auditor", "3"),
        reference: "REG-2",
      }),
      template: "admin_verification_release",
    },
    {
      event: decisionNotice({
        dedupeKey: "case-auditor-decision",
        recipient: recipient("auditor", "3"),
        reference: "REG-2",
      }),
      template: "admin_verification_decision",
    },
    {
      event: {
        body: "Legacy body",
        recipient: recipient("auditor", "3"),
        relatedId: "REG-3",
        relatedType: "verification_request",
        title: "Legacy title",
      } satisfies VerificationNoticeEvent,
      template: "admin_verification_notice",
    },
  ] as const;

  it("queues each purpose with its role template and in-app type", async () => {
    const pending: Parameters<
      NoticeOutboxRepositoryContract["enqueueNotice"]
    >[0][] = [];

    const outbox = {
      ...unusedOutbox,
      enqueueNotice: (
        input: Parameters<NoticeOutboxRepositoryContract["enqueueNotice"]>[0]
      ) =>
        Effect.sync(() => {
          pending.push(input);

          return { id: `job-${pending.length}` };
        }),
    } satisfies NoticeOutboxRepositoryContract;

    await runQueued(
      cases.map((item) => item.event),
      outbox
    );

    expect(
      pending.map((item) => ({
        template: item.payload.template,
        type: noticeContentOf({
          template: item.payload.template,
          variables: item.payload.variables,
        }).notificationType,
      }))
    ).toStrictEqual(
      cases.map((item) => ({
        template: item.template,
        type: expectedTypeFor(item.template),
      }))
    );

    const interview = pending.find(
      (item) => item.payload.template === "student_interview_cancelled"
    );

    expect(interview?.payload.variables).toMatchObject({
      company: "Acme",
      role: "Developer",
    });
    expect(
      pending
        .slice(0, -1)
        .every((item) => item.payload.dedupeKey?.startsWith("case-") === true)
    ).toBeTruthy();
    expect(pending.at(-1)?.payload.dedupeKey).toBeUndefined();
  });

  it("propagates outbox failures as verification database errors", async () => {
    const outbox = {
      ...unusedOutbox,
      enqueueNotice: () =>
        Effect.fail(notificationDatabaseError("queue_notice")),
    } satisfies NoticeOutboxRepositoryContract;

    const failure = await Effect.runPromise(
      runWithOutbox(
        queueVerificationNotice(
          decisionNotice({
            recipient: recipient("student", "1"),
            reference: "REG-4",
          }),
          "could_not_decide_the_request"
        ),
        outbox
      ).pipe(
        Effect.match({
          onFailure: (error) => ({
            reason: error.reason,
            tag: error._tag,
          }),
          onSuccess: () => null,
        })
      )
    );

    expect(failure).toStrictEqual({
      reason: "could_not_decide_the_request",
      tag: "VerificationDatabaseError",
    });
  });
});
