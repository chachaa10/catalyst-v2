import type { Actor } from "@catalyst-v2/core/identity";
import {
  listFailedNotices,
  listNoticesByStatus,
  listOwnNotices,
  readNoticeCounts,
} from "@catalyst-v2/core/notifications";
import type { NotificationRow } from "@catalyst-v2/core/notifications";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const bulkBase = Date.parse("2026-05-01T00:00:00.000Z");

interface BulkNoticeJob {
  attempts: number;
  completedAt?: Date;
  createdAt: Date;
  idempotencyKey: string;
  jobType: "email_notification" | "file_scan";
  lastError?: string;
  payload: {
    recipientEmail: string;
    template: string;
    variables: Record<string, string>;
  };
  status: "pending" | "processing" | "retry" | "completed" | "failed";
  subjectId: bigint;
  subjectSlug: string;
  subjectType: string;
}

const jobsForBulkNotice = (
  notification: { id: bigint; slug: string },
  index: number
) => {
  const createdAt = new Date(bulkBase + index * 60_000 + 1000);

  const payload = {
    recipientEmail: `bulk${index}@test.local`,
    template: "admin_data_request",
    variables: {},
  };

  const baseJob = {
    attempts: 1,
    jobType: "email_notification" as const,
    payload,
    subjectId: notification.id,
    subjectSlug: notification.slug,
    subjectType: "notification",
  };

  const jobs: BulkNoticeJob[] = [];

  if (index % 4 === 0) {
    jobs.push(
      {
        ...baseJob,
        completedAt: new Date(createdAt.getTime() + 500),
        createdAt,
        idempotencyKey: `bulk-${index}-old`,
        status: "completed",
      },
      {
        ...baseJob,
        attempts: 5,
        createdAt: new Date(createdAt.getTime() + 1000),
        idempotencyKey: `bulk-${index}-new`,
        lastError: `failed ${index}`,
        status: "failed",
      }
    );
  } else if (index % 4 === 1) {
    jobs.push(
      {
        ...baseJob,
        createdAt,
        idempotencyKey: `bulk-${index}-old`,
        lastError: `old failed ${index}`,
        status: "failed",
      },
      {
        ...baseJob,
        attempts: 2,
        completedAt: new Date(createdAt.getTime() + 1500),
        createdAt: new Date(createdAt.getTime() + 1000),
        idempotencyKey: `bulk-${index}-new`,
        status: "completed",
      }
    );
  } else if (index % 4 === 2) {
    const statuses = ["pending", "retry", "processing"] as const;

    jobs.push({
      ...baseJob,
      createdAt,
      idempotencyKey: `bulk-${index}-single`,
      status: statuses[index % 3] ?? "pending",
    });
  } else if (index % 8 === 3) {
    jobs.push({
      ...baseJob,
      createdAt,
      idempotencyKey: `bulk-${index}-wrong-type`,
      jobType: "file_scan",
      status: "failed",
    });
  }

  return jobs;
};

const noticeSummary = (row: NotificationRow | undefined) =>
  row === undefined
    ? null
    : {
        attempts: row.attempts,
        error: row.error,
        recipientEmail: row.recipientEmail,
        sentAt: row.sentAt,
        status: row.status,
        template: row.template,
      };

describe("notice reads SQL pushdown", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("counts and paginates failed notices across more than 1000 notices and 200 jobs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const recipientId = BigInt(actor.userId);
      const total = 1005;

      const notifications = await db.orm.public.Notification.createAll(
        Array.from({ length: total }, (...[, index]) => ({
          body: `Bulk notice ${index}`,
          createdAt: new Date(bulkBase + index * 60_000),
          notificationType: "deadline" as const,
          recipientId,
          slug: `bulk-notice-${index}`,
          title: `Bulk notice ${index}`,
        }))
      );

      await db.orm.public.Job.createAll(
        notifications.flatMap((notification, index) =>
          jobsForBulkNotice(notification, index)
        )
      );

      const counts = await run(readNoticeCounts({ actor }));
      const failedOne = await run(listFailedNotices({ actor, limit: 0 }));
      const failedFive = await run(listFailedNotices({ actor, limit: 5 }));
      const failedMiddle = await run(listFailedNotices({ actor, limit: 250 }));
      const failedMax = await run(listFailedNotices({ actor, limit: 500 }));

      const allFive = await run(
        listNoticesByStatus({ actor, limit: 5, status: null })
      );

      const queuedFive = await run(
        listNoticesByStatus({ actor, limit: 5, status: "queued" })
      );

      const sentThree = await run(
        listNoticesByStatus({ actor, limit: 3, status: "sent" })
      );

      expect({
        allFive: allFive.map((row) => [row.id, row.status]),
        countsFailed: counts.failed,
        failedFive: failedFive.map((row) => [row.id, row.status]),
        failedMaxLength: failedMax.length,
        failedMiddleLength: failedMiddle.length,
        failedMiddleStatuses: [
          ...new Set(failedMiddle.map((row) => row.status)),
        ],
        failedOne: failedOne.map((row) => row.id),
        queuedFive: queuedFive.map((row) => [row.id, row.status]),
        sentThree: sentThree.map((row) => [row.id, row.status]),
      }).toStrictEqual({
        allFive: [
          ["bulk-notice-1004", "failed"],
          ["bulk-notice-1003", "queued"],
          ["bulk-notice-1002", "queued"],
          ["bulk-notice-1001", "sent"],
          ["bulk-notice-1000", "failed"],
        ],
        countsFailed: 252,
        failedFive: [
          ["bulk-notice-1004", "failed"],
          ["bulk-notice-1000", "failed"],
          ["bulk-notice-996", "failed"],
          ["bulk-notice-992", "failed"],
          ["bulk-notice-988", "failed"],
        ],
        failedMaxLength: 200,
        failedMiddleLength: 200,
        failedMiddleStatuses: ["failed"],
        failedOne: ["bulk-notice-1004"],
        queuedFive: [
          ["bulk-notice-1003", "queued"],
          ["bulk-notice-1002", "queued"],
          ["bulk-notice-999", "queued"],
          ["bulk-notice-998", "queued"],
          ["bulk-notice-995", "queued"],
        ],
        sentThree: [
          ["bulk-notice-1001", "sent"],
          ["bulk-notice-997", "sent"],
          ["bulk-notice-993", "sent"],
        ],
      });
    });
  });

  it("keeps latest job details, template fallback and tie-break semantics", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const adminId = BigInt(actor.userId);
      const { scopeId } = actor;

      if (scopeId === null) {
        throw new Error("Seeded admin has no institution scope");
      }

      const base = Date.parse("2026-06-01T12:00:00.000Z");

      const createNotice = async (input: {
        createdAt: string;
        isRead?: boolean;
        notificationType?: "application" | "deadline";
        readAt?: Date | null;
        recipientId?: bigint;
        slug: string;
        title?: string;
      }) =>
        await db.orm.public.Notification.create({
          body: `Body ${input.slug}`,
          createdAt: new Date(input.createdAt),
          isRead: input.isRead ?? false,
          notificationType: input.notificationType ?? "deadline",
          readAt: input.readAt ?? null,
          recipientId: input.recipientId ?? adminId,
          slug: input.slug,
          title: input.title ?? `Title ${input.slug}`,
        });

      const createJob = async (input: {
        attempts?: number;
        completedAt?: Date | null;
        createdAt: Date;
        idempotencyKey: string;
        jobType?: "email_notification" | "file_scan";
        lastError?: string | null;
        notification: { id: bigint; slug: string };
        payload?: { template: string; variables?: Record<string, string> };
        status: "completed" | "failed" | "pending" | "processing" | "retry";
        subjectId?: bigint;
        subjectType?: string;
      }) =>
        await db.orm.public.Job.create({
          attempts: input.attempts ?? 0,
          completedAt: input.completedAt ?? null,
          createdAt: input.createdAt,
          idempotencyKey: input.idempotencyKey,
          jobType: input.jobType ?? "email_notification",
          lastError: input.lastError ?? null,
          payload: input.payload ?? {
            template: "admin_data_request",
            variables: {},
          },
          status: input.status,
          subjectId: input.subjectId ?? input.notification.id,
          subjectSlug: input.notification.slug,
          subjectType: input.subjectType ?? "notification",
        });

      const missingJob = await createNotice({
        createdAt: new Date(base + 0).toISOString(),
        notificationType: "application",
        slug: "missing-job",
      });

      const failedLatest = await createNotice({
        createdAt: new Date(base + 60_000).toISOString(),
        slug: "failed-latest",
      });

      const sentAfterFailed = await createNotice({
        createdAt: new Date(base + 120_000).toISOString(),
        slug: "sent-after-failed",
      });

      const latestTie = await createNotice({
        createdAt: new Date(base + 180_000).toISOString(),
        slug: "latest-tie",
      });

      const pendingJob = await createNotice({
        createdAt: new Date(base + 240_000).toISOString(),
        slug: "pending-job",
      });

      const retryJob = await createNotice({
        createdAt: new Date(base + 300_000).toISOString(),
        slug: "retry-job",
      });

      const wrongJobType = await createNotice({
        createdAt: new Date(base + 360_000).toISOString(),
        slug: "wrong-job-type",
      });

      const wrongSubjectType = await createNotice({
        createdAt: new Date(base + 420_000).toISOString(),
        slug: "wrong-subject-type",
      });

      const student = await db.orm.public.User.create({
        email: "read-student@test.local",
        givenName: "Rita",
        institutionId: BigInt(scopeId),
        name: "Rita Reader",
        role: "student",
        slug: "read-student",
        status: "active",
        surname: "Reader",
      });

      const studentActor: Actor = {
        assignmentId: student.slug,
        role: "student",
        scopeId,
        scopeType: "institution",
        userId: String(student.id),
      };

      const studentUnread = await createNotice({
        createdAt: new Date(base + 600_000).toISOString(),
        recipientId: student.id,
        slug: "student-unread",
      });

      const studentRead = await createNotice({
        createdAt: new Date(base + 540_000).toISOString(),
        isRead: true,
        readAt: new Date(base + 550_000),
        recipientId: student.id,
        slug: "student-read",
      });

      const studentOldUnread = await createNotice({
        createdAt: new Date(base + 480_000).toISOString(),
        recipientId: student.id,
        slug: "student-unread-old",
      });

      await createJob({
        completedAt: new Date(base + 61_000),
        createdAt: new Date(base + 60_500),
        idempotencyKey: "failed-latest-old",
        notification: failedLatest,
        status: "completed",
      });
      await createJob({
        attempts: 5,
        createdAt: new Date(base + 61_000),
        idempotencyKey: "failed-latest-new",
        lastError: "boom",
        notification: failedLatest,
        payload: { template: "", variables: {} },
        status: "failed",
      });
      await createJob({
        createdAt: new Date(base + 120_500),
        idempotencyKey: "sent-old",
        lastError: "old failure",
        notification: sentAfterFailed,
        status: "failed",
      });
      await createJob({
        attempts: 2,
        completedAt: new Date(base + 123_000),
        createdAt: new Date(base + 122_000),
        idempotencyKey: "sent-new",
        notification: sentAfterFailed,
        payload: { template: "admin_verification_notice", variables: {} },
        status: "completed",
      });
      await createJob({
        createdAt: new Date(base + 181_000),
        idempotencyKey: "tie-old",
        notification: latestTie,
        status: "pending",
      });
      await createJob({
        createdAt: new Date(base + 181_000),
        idempotencyKey: "tie-new",
        lastError: "tie failure",
        notification: latestTie,
        status: "failed",
      });
      await createJob({
        attempts: 1,
        createdAt: new Date(base + 241_000),
        idempotencyKey: "pending-single",
        notification: pendingJob,
        status: "pending",
      });
      await createJob({
        attempts: 3,
        createdAt: new Date(base + 301_000),
        idempotencyKey: "retry-single",
        notification: retryJob,
        status: "retry",
      });
      await createJob({
        createdAt: new Date(base + 361_000),
        idempotencyKey: "wrong-type-single",
        jobType: "file_scan",
        lastError: "ignored",
        notification: wrongJobType,
        status: "failed",
      });
      await createJob({
        createdAt: new Date(base + 421_000),
        idempotencyKey: "wrong-subject-single",
        lastError: "ignored",
        notification: wrongSubjectType,
        status: "failed",
        subjectType: "activation",
      });

      const allAdminRows = await run(
        listNoticesByStatus({ actor, limit: 200, status: null })
      );

      const byId = new Map(allAdminRows.map((row) => [row.id, row]));

      const failedRows = await run(
        listNoticesByStatus({ actor, limit: 50, status: "failed" })
      );

      const sentRows = await run(
        listNoticesByStatus({ actor, limit: 50, status: "sent" })
      );

      const ownRows = await run(
        listOwnNotices({ actor: studentActor, limit: 10 })
      );

      const ownUnread = await run(
        listOwnNotices({ actor: studentActor, limit: 10, unreadOnly: true })
      );

      const ownAll = await run(
        listOwnNotices({ actor: studentActor, limit: 10, unreadOnly: false })
      );

      expect({
        failedLatest: noticeSummary(byId.get(failedLatest.slug)),
        failedRows: failedRows.map((row) => row.id),
        latestTie: noticeSummary(byId.get(latestTie.slug)),
        missingJob: noticeSummary(byId.get(missingJob.slug)),
        ownAll: ownAll.map((row) => row.id),
        ownEmails: [...new Set(ownRows.map((row) => row.recipientEmail))],
        ownRows: ownRows.map((row) => row.id),
        ownUnread: ownUnread.map((row) => row.id),
        pendingJob: noticeSummary(byId.get(pendingJob.slug)),
        retryJob: noticeSummary(byId.get(retryJob.slug)),
        sentAfterFailed: noticeSummary(byId.get(sentAfterFailed.slug)),
        sentRows: sentRows.map((row) => row.id),
        wrongJobType: noticeSummary(byId.get(wrongJobType.slug)),
        wrongSubjectType: noticeSummary(byId.get(wrongSubjectType.slug)),
      }).toStrictEqual({
        failedLatest: {
          attempts: 5,
          error: "boom",
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "failed",
          template: "deadline",
        },
        failedRows: [latestTie.slug, failedLatest.slug],
        latestTie: {
          attempts: 0,
          error: "tie failure",
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "failed",
          template: "admin_data_request",
        },
        missingJob: {
          attempts: 0,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "queued",
          template: "application",
        },
        ownAll: [studentUnread.slug, studentRead.slug, studentOldUnread.slug],
        ownEmails: [student.email],
        ownRows: [studentUnread.slug, studentRead.slug, studentOldUnread.slug],
        ownUnread: [studentUnread.slug, studentOldUnread.slug],
        pendingJob: {
          attempts: 1,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "queued",
          template: "admin_data_request",
        },
        retryJob: {
          attempts: 3,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "queued",
          template: "admin_data_request",
        },
        sentAfterFailed: {
          attempts: 2,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: new Date(base + 123_000).toISOString(),
          status: "sent",
          template: "admin_verification_notice",
        },
        sentRows: [sentAfterFailed.slug],
        wrongJobType: {
          attempts: 0,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "queued",
          template: "deadline",
        },
        wrongSubjectType: {
          attempts: 0,
          error: null,
          recipientEmail: "ada-admin@test.local",
          sentAt: null,
          status: "queued",
          template: "deadline",
        },
      });
    });
  });
});
