import type { ResiliencePolicy } from "@catalyst-v2/core/layers";
import {
  NoticeMailer,
  noticeRetryDelaysMinutes,
  notificationUnavailableError,
  relayDueNotices,
  studentNoticeCategoryForType,
} from "@catalyst-v2/core/notifications";
import { withTransaction } from "@catalyst-v2/core/transaction";
import type { Database } from "@catalyst-v2/db";
import {
  decisionNotice,
  queueVerificationNotices,
  resubmissionNotice,
  vacancyNotice,
} from "@core/modules/verification/application/verification-notices";
import { Effect, Layer, Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const jobPayloadSchema = Schema.Struct({
  template: Schema.String,
});

const mailerPolicy = {
  baseDelay: "1 millis",
  retries: 0,
  timeout: "100 millis",
} as const satisfies ResiliencePolicy;

const seedRecipients = async (db: Database, institutionId: string) => {
  const student = await db.orm.public.User.create({
    email: "notice-student@test.local",
    givenName: "Student",
    institutionId: BigInt(institutionId),
    name: "Student",
    role: "student",
    slug: "notice-student",
    status: "active",
    surname: "Tester",
  });

  const auditor = await db.orm.public.User.create({
    email: "notice-auditor@test.local",
    givenName: "Auditor",
    institutionId: BigInt(institutionId),
    name: "Auditor",
    role: "auditor",
    slug: "notice-auditor",
    status: "active",
    surname: "Tester",
  });

  return { auditor, student };
};

describe("verification notice outbox", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("enqueues decision, vacancy and resubmission notices once with matching templates and categories", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const { auditor, student } = await seedRecipients(db, institutionId);

      const studentRecipient = {
        email: student.email,
        id: String(student.id),
        role: "student",
      };

      const auditorRecipient = {
        email: auditor.email,
        id: String(auditor.id),
        role: "auditor",
      };

      const events = [
        decisionNotice({
          body: "Your company registration was approved.",
          recipient: studentRecipient,
          reference: "REG-100",
          title: "Registration approved",
        }),
        decisionNotice({
          body: "Your external host was approved.",
          external: true,
          recipient: studentRecipient,
          reference: "EXT-100",
          title: "External host approved",
        }),
        vacancyNotice({
          body: "A company for your application has a vacancy.",
          recipient: studentRecipient,
          reference: "APP-100",
          relatedId: "APP-100",
          relatedType: "application",
        }),
        resubmissionNotice({
          recipient: auditorRecipient,
          reference: "REG-100",
        }),
      ];

      await run(
        withTransaction(
          queueVerificationNotices(events, "could_not_complete_the_action")
        )
      );

      const notifications = await db.orm.public.Notification.select(
        "body",
        "notificationType",
        "subjectSlug",
        "subjectType",
        "title"
      )
        .orderBy((x) => x.id.asc())
        .all();

      const jobs = await db.orm.public.Job.select(
        "attempts",
        "jobType",
        "payload",
        "status"
      )
        .orderBy((x) => x.id.asc())
        .all();

      expect(
        notifications.map((row) => ({
          body: row.body,
          category: studentNoticeCategoryForType(row.notificationType),
          notificationType: row.notificationType,
          subjectSlug: row.subjectSlug,
          subjectType: row.subjectType,
          title: row.title,
        }))
      ).toStrictEqual([
        {
          body: "Your company registration was approved.",
          category: "applications",
          notificationType: "company_verification",
          subjectSlug: "REG-100",
          subjectType: "verification_request",
          title: "Verification decision: Registration approved",
        },
        {
          body: "Your external host was approved.",
          category: "external-internship",
          notificationType: "external_placement",
          subjectSlug: "EXT-100",
          subjectType: "verification_request",
          title: "External host approved",
        },
        {
          body: "A company for your application has a vacancy.",
          category: "applications",
          notificationType: "application",
          subjectSlug: "APP-100",
          subjectType: "application",
          title: "Company vacancy notice",
        },
        {
          body: `The applicant resubmitted verification request REG-100. Open Catalyst to review the corrected submission.`,
          category: "applications",
          notificationType: "company_verification",
          subjectSlug: "REG-100",
          subjectType: "verification_request",
          title: "Verification request resubmitted: REG-100",
        },
      ]);

      expect(
        jobs.map((job) => ({
          attempts: job.attempts,
          jobType: job.jobType,
          status: job.status,
          template: Schema.decodeUnknownSync(jobPayloadSchema)(job.payload)
            .template,
        }))
      ).toStrictEqual([
        {
          attempts: 0,
          jobType: "email_notification",
          status: "pending",
          template: "student_verification_decision",
        },
        {
          attempts: 0,
          jobType: "email_notification",
          status: "pending",
          template: "student_external_host_notice",
        },
        {
          attempts: 0,
          jobType: "email_notification",
          status: "pending",
          template: "student_vacancy_notice",
        },
        {
          attempts: 0,
          jobType: "email_notification",
          status: "pending",
          template: "admin_verification_resubmission",
        },
      ]);

      await run(
        withTransaction(
          queueVerificationNotices(events, "could_not_complete_the_action")
        )
      );

      expect({
        jobs: await db.orm.public.Job.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
        notifications: await db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total),
      }).toStrictEqual({ jobs: 4, notifications: 4 });
    });
  });

  it("retries a failed verification email and keeps one in-app notice", async () => {
    let calls = 0;
    const sent: string[] = [];

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message) => {
          calls += 1;

          if (calls === 1) {
            return Effect.fail(
              notificationUnavailableError({
                detail: "smtp timeout",
                reason: "mail_delivery_failed",
                transient: true,
              })
            );
          }

          sent.push(message.to);

          return Effect.void;
        },
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { institutionId } = await seedAdmin(db);
        const { student } = await seedRecipients(db, institutionId);

        const event = decisionNotice({
          dedupeKey: "verification-decision-retry-1",
          recipient: {
            email: student.email,
            id: String(student.id),
            role: "student",
          },
          reference: "REG-RETRY",
          title: "Registration approved",
        });

        await run(
          withTransaction(
            queueVerificationNotices([event], "could_not_decide_the_request")
          )
        );

        const queuedJob = await db.orm.public.Job.where({
          subjectType: "notification",
        }).firstOrThrow();

        const now = new Date(
          (queuedJob.nextAttemptAt ?? new Date()).getTime() + 1000
        );

        const first = await run(relayDueNotices({ now }));

        const retriedJob = await db.orm.public.Job.where({
          id: queuedJob.id,
        }).firstOrThrow();

        const nextNow = new Date(
          now.getTime() + (noticeRetryDelaysMinutes[0] ?? 1) * 60_000
        );

        const second = await run(relayDueNotices({ now: nextNow }));

        const completedJob = await db.orm.public.Job.where({
          id: queuedJob.id,
        }).firstOrThrow();

        expect({
          completed: {
            attempts: completedJob.attempts,
            status: completedJob.status,
          },
          first,
          notificationCount: await db.orm.public.Notification.aggregate(
            (a) => ({ total: a.count() })
          ).then((r) => r.total),
          retried: {
            attempts: retriedJob.attempts,
            lastError: retriedJob.lastError,
            status: retriedJob.status,
          },
          second,
          sent,
        }).toStrictEqual({
          completed: { attempts: 2, status: "completed" },
          first: { failed: 1, sent: 0 },
          notificationCount: 1,
          retried: {
            attempts: 1,
            lastError: "smtp timeout",
            status: "retry",
          },
          second: { failed: 0, sent: 1 },
          sent: [student.email],
        });
      },
      { noticeMailer: mailer, noticeMailerPolicy: mailerPolicy }
    );
  });
});
