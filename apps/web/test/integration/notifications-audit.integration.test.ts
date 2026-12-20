import type { Actor } from "@catalyst-v2/core/identity";
import {
  retryNotice,
  sendInboxMessage,
  startAnnouncementInquiry,
  startOrResumeInboxThread,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const now = new Date("2026-06-01T12:00:00.000Z");

const seedStudentContext = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);

  const student = await db.user.create({
    data: {
      email: "sofia@test.local",
      givenName: "Sofia",
      institutionId: BigInt(institutionId),
      name: "Sofia Student",
      role: "student",
      slug: "audit-student",
      status: "active",
      surname: "Student",
    },
  });

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: "2026-1",
      endDate: new Date("2026-12-18"),
      institutionId: BigInt(institutionId),
      name: "2026-2027 First Semester",
      semester: "first",
      slug: "audit-term",
      startDate: new Date("2026-08-16"),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: BigInt(institutionId),
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: "audit-program",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "audit-section",
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: "audit-enrollment",
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.announcement.create({
    data: {
      authorId: BigInt(admin.userId),
      body: "Announcement body",
      publishAt: new Date("2026-05-01T00:00:00.000Z"),
      scopeType: "system_wide",
      slug: "audit-announcement",
      status: "published",
      title: "Audit announcement",
    },
  });

  await db.accountCorrectionRequest.create({
    data: {
      proposedChanges: { givenName: "Sofia" },
      reason: "Name correction",
      recordVersion: 1,
      requesterId: student.id,
      reviewerId: BigInt(admin.userId),
      slug: "audit-correction",
      targetUserId: student.id,
    },
  });

  const studentActor: Actor = {
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  };

  return { admin, studentActor };
};

const seedFailedNotice = async (db: Database, recipientId: string) => {
  const notification = await db.notification.create({
    data: {
      body: "Notice body text",
      notificationType: "deadline",
      recipientId: BigInt(recipientId),
      slug: "audit-retry-source",
      title: "Notice subject",
    },
  });

  await db.job.create({
    data: {
      attempts: 5,
      idempotencyKey: "notification:audit-retry-source",
      jobType: "email_notification",
      lastError: "permanent failure",
      payload: {
        recipientEmail: "admin@test.local",
        template: "admin_data_request",
        variables: {},
      },
      status: "failed",
      subjectId: notification.id,
      subjectSlug: notification.slug,
      subjectType: "notification",
    },
  });

  return notification;
};

describe("notification audit writes replayed by use cases", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("records inbox thread and message audits in write order", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);

      const started = await run(
        startOrResumeInboxThread({
          actor: studentActor,
          now,
          subjectSlug: "audit-correction",
          subjectType: "account_correction",
        })
      );

      expect(started).toMatchObject({ created: true, kind: "thread" });

      const startSlug = started.kind === "thread" ? started.slug : null;

      const firstInquiry = await run(
        startAnnouncementInquiry({
          actor: studentActor,
          announcementSlug: "audit-announcement",
          body: "Question about the activity",
          messageNonce: "audit-inquiry-1",
          now,
        })
      );

      expect(firstInquiry).toMatchObject({ kind: "thread" });

      const firstInquirySlug =
        firstInquiry.kind === "thread" ? firstInquiry.value.slug : null;

      const secondInquiry = await run(
        startAnnouncementInquiry({
          actor: studentActor,
          announcementSlug: "audit-announcement",
          body: "Another question about the activity",
          messageNonce: "audit-inquiry-2",
          now,
        })
      );

      expect(secondInquiry).toMatchObject({
        kind: "thread",
        value: { created: false },
      });

      const reply = await run(
        sendInboxMessage({
          actor: studentActor,
          attachments: [],
          body: "Follow up question",
          nonce: "audit-reply-1",
          now,
          threadSlug: startSlug ?? "",
        })
      );

      expect(reply.duplicate).toBeFalsy();

      const rows = await db.auditLog.findMany({
        orderBy: { id: "asc" },
        where: {
          action: { in: ["inbox.thread.start", "inbox.message.send"] },
        },
      });

      expect(
        rows.map((row) => ({
          action: row.action,
          actorId: String(row.actorId),
          entitySlug: row.entitySlug,
          entityType: row.entityType,
          values: row.newValues,
        }))
      ).toStrictEqual([
        {
          action: "inbox.thread.start",
          actorId: studentActor.userId,
          entitySlug: startSlug,
          entityType: "communication_thread",
          values: {
            audienceId: admin.userId,
            subjectSlug: "audit-correction",
            subjectType: "account_correction",
            outcome: "done",
          },
        },
        {
          action: "inbox.thread.start",
          actorId: studentActor.userId,
          entitySlug: firstInquirySlug,
          entityType: "communication_thread",
          values: {
            audienceId: admin.userId,
            subjectSlug: "audit-announcement",
            subjectType: "announcement",
            outcome: "done",
          },
        },
        {
          action: "inbox.message.send",
          actorId: studentActor.userId,
          entitySlug: "msg-audit-inquiry-1",
          entityType: "thread_message",
          values: { attachmentCount: 0, outcome: "done" },
        },
        {
          action: "inbox.message.send",
          actorId: studentActor.userId,
          entitySlug: "msg-audit-inquiry-2",
          entityType: "thread_message",
          values: { attachmentCount: 0, outcome: "done" },
        },
        {
          action: "inbox.message.send",
          actorId: studentActor.userId,
          entitySlug: "msg-audit-reply-1",
          entityType: "thread_message",
          values: { attachmentCount: 0, outcome: "done" },
        },
      ]);
    });
  });

  it("records a resend audit row through the notice outbox facade", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin } = await seedAdmin(db);
      const source = await seedFailedNotice(db, admin.userId);

      const retried = await run(
        retryNotice({ actor: admin, id: source.slug, now })
      );

      expect(retried.status).toBe("queued");

      const rows = await db.auditLog.findMany({
        where: { action: "notice.resend" },
      });

      expect(rows).toHaveLength(1);

      const [row] = rows;

      expect(row).toMatchObject({
        action: "notice.resend",
        actorId: BigInt(admin.userId),
        actorRole: "admin",
        entityId: BigInt(admin.userId),
        entityType: "user",
        newValues: {
          noticeId: retried.id,
          previousNoticeId: source.slug,
          outcome: "done",
        },
      });
    });
  });
});
