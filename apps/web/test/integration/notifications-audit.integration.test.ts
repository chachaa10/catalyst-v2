import type { Actor } from "@catalyst-v2/core/identity";
import {
  listFailedNotices,
  listNoticesByStatus,
  readNoticeCounts,
  retryNotice,
  sendInboxMessage,
  startAnnouncementInquiry,
  startOrResumeInboxThread,
} from "@catalyst-v2/core/notifications";
import {
  dispatchBroadcasts,
  readStudentAnnouncement,
  publishBroadcast,
  setBroadcastEmail,
  broadcastOptions,
} from "@catalyst-v2/core/placements";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { all } from "../orm-client";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const now = new Date("2026-06-01T12:00:00.000Z");

const seedStudentContext = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);

  const student = await db.orm.public.User.create({
    email: "sofia@test.local",
    givenName: "Sofia",
    institutionId: BigInt(institutionId),
    name: "Sofia Student",
    role: "student",
    slug: "audit-student",
    status: "active",
    surname: "Student",
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1",
    endDate: "2026-12-18",
    institutionId: BigInt(institutionId),
    name: "2026-2027 First Semester",
    semester: "first",
    slug: "audit-term",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: BigInt(institutionId),
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "audit-program",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "audit-section",
    termId: term.id,
    yearLevel: 3,
  });

  await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "audit-enrollment",
    status: "enrolled",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  await db.orm.public.Announcement.create({
    authorId: BigInt(admin.userId),
    body: "Announcement body",
    publishAt: new Date("2026-05-01T00:00:00.000Z"),
    scopeType: "system_wide",
    slug: "audit-announcement",
    status: "published",
    title: "Audit announcement",
  });

  await db.orm.public.AccountCorrectionRequest.create({
    proposedChanges: { givenName: "Sofia" },
    reason: "Name correction",
    recordVersion: 1,
    requesterId: student.id,
    reviewerId: BigInt(admin.userId),
    slug: "audit-correction",
    targetUserId: student.id,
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
  const notification = await db.orm.public.Notification.create({
    body: "Notice body text",
    notificationType: "deadline",
    recipientId: BigInt(recipientId),
    slug: "audit-retry-source",
    title: "Notice subject",
  });

  await db.orm.public.Job.create({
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
  });

  return notification;
};

describe("notification audit writes replayed by use cases", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("publishes internal broadcasts and honors normal email preferences", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);
      const studentId = BigInt(studentActor.userId);

      const publish = (actor: Actor, important: boolean, audience = "school") =>
        publishBroadcast({
          actor,
          important,
          audience,
          title: `School update ${admin.userId}`,
          body: "Please check the new timetable.",
        });

      await db.orm.public.User.create({
        role: "company_representative",
        email: "outside@test.local",
        slug: "external-rep",
        name: "Outside",
        givenName: "A",
        surname: "B",
        status: "active",
        institutionId: BigInt(admin.scopeId ?? 0),
        announcementEmail: true,
      });
      const denied = await run(outcomeOf(publish(studentActor, true)));

      await run(publish(admin, false));

      const notificationsRows = await db.orm.public.Notification.where({
        recipientId: studentId,
      }).aggregate((a) => ({ total: a.count() }));

      const notifications = notificationsRows.total;

      const jobsBeforeEmailRows = await db.orm.public.Job.aggregate((a) => ({
        total: a.count(),
      }));

      const jobsBeforeEmail = jobsBeforeEmailRows.total;

      await run(publish(admin, true));

      const jobsAfterEnabledRows = await db.orm.public.Job.aggregate((a) => ({
        total: a.count(),
      }));

      const jobsAfterEnabled = jobsAfterEnabledRows.total;

      await run(setBroadcastEmail(studentActor, true));

      const representative = await db.orm.public.User.create({
        email: "broadcast-rep@test.local",
        givenName: "Rina",
        institutionId: BigInt(admin.scopeId ?? 0),
        name: "Rina Representative",
        role: "company_representative",
        slug: "broadcast-rep",
        status: "active",
        surname: "Representative",
      });

      const representativeOutcome = await run(
        outcomeOf(
          setBroadcastEmail(
            {
              assignmentId: representative.slug,
              role: "company_representative",
              scopeId: "broadcast-company",
              scopeType: "company",
              userId: String(representative.id),
            },
            true
          )
        )
      );

      await run(publish(admin, false));

      const jobsFinalRows = await db.orm.public.Job.aggregate((a) => ({
        total: a.count(),
      }));

      expect({
        deniedOk: denied.code === "ok",
        jobsAfterEnabled,
        jobsBeforeEmail,
        jobsFinal: jobsFinalRows.total,
        notifications,
        representativeCode: representativeOutcome.code,
      }).toStrictEqual({
        deniedOk: false,
        jobsAfterEnabled: 1,
        jobsBeforeEmail: 0,
        jobsFinal: 2,
        notifications: 1,
        representativeCode: "FORBIDDEN",
      });
    });
  });

  it("limits Adviser broadcasts to current assignments and marks edits without resending", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin } = await seedStudentContext(db);

      const user = await db.orm.public.User.create({
        role: "adviser",
        email: "mentor@test.local",
        slug: "mentor",
        name: "Mentor",
        givenName: "A",
        surname: "B",
        status: "active",
        institutionId: BigInt(admin.scopeId ?? 0),
      });

      const actor: Actor = {
        ...admin,
        role: "adviser",
        userId: String(user.id),
      };

      const enrollment = await db.orm.public.Enrollment.firstOrThrow();
      await db.orm.public.AdviserAssignment.create({
        slug: "assigned",
        adviserId: user.id,
        assignedById: BigInt(admin.userId),
        termId: enrollment.termId,
        programId: enrollment.programId,
      });

      const input = {
        actor,
        important: true,
        title: "Class update",
        body: "New schedule for our class.",
        audience: "assigned",
      };

      const denied = await run(
        outcomeOf(publishBroadcast({ ...input, audience: "school" }))
      );

      await run(publishBroadcast({ ...input, important: false }));
      expect(denied.code).not.toBe("ok");
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(0);
      const post = await run(publishBroadcast(input));
      await run(
        publishBroadcast({
          ...input,
          slug: post.slug,
          title: "Updated schedule",
        })
      );
      const publishAt = new Date(Date.now() + 60_000);
      await run(publishBroadcast({ ...input, publishAt }));
      await db.orm.public.AdviserAssignment.where(all()).updateAndCount({
        revokedAt: new Date(),
      });
      await run(dispatchBroadcasts(publishAt));
      await db.orm.public.AdviserAssignment.where(all()).updateAndCount({
        revokedAt: null,
      });
      const options = await run(broadcastOptions(actor));
      expect(options.posts).toContainEqual(
        expect.objectContaining({ edited: true, title: "Updated schedule" })
      );
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(1);
      await expect(
        db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(2);
    });
  });

  it("keeps later enrollees out of the published audience and displays edits", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);

      const input = {
        actor: admin,
        important: true,
        title: "Term dates",
        body: "New dates for this term.",
        audience: "school",
      };

      await db.orm.public.Enrollment.where(all()).updateAndCount({
        status: "inactive",
      });
      const earlier = await run(publishBroadcast(input));
      await db.orm.public.Enrollment.where(all()).updateAndCount({
        status: "enrolled",
      });

      const denied = await run(
        outcomeOf(
          readStudentAnnouncement({ actor: studentActor, slug: earlier.slug })
        )
      );

      expect(denied.code).not.toBe("ok");
      const current = await run(publishBroadcast(input));
      await run(
        publishBroadcast({
          ...input,
          slug: current.slug,
          title: "Corrected dates",
        })
      );

      const detail = await run(
        readStudentAnnouncement({ actor: studentActor, slug: current.slug })
      );

      expect(detail.title).toBe("Important · Edited · Corrected dates");
    });
  });

  it("claims scheduled broadcasts once and resolves membership at dispatch", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const { admin, studentActor } = await seedStudentContext(db);
        const publishAt = new Date(Date.now() + 60_000);
        await db.orm.public.Enrollment.where(all()).updateAndCount({
          status: "inactive",
        });

        const scheduled = await run(
          publishBroadcast({
            actor: admin,
            title: "Upcoming term",
            body: "Term opens on Monday.",
            audience: "school",
            important: true,
            publishAt,
          })
        );

        await db.orm.public.Enrollment.where(all()).updateAndCount({
          status: "enrolled",
        });
        await run(dispatchBroadcasts(new Date(publishAt.getTime() - 1)));

        const hidden = await run(
          outcomeOf(
            readStudentAnnouncement({
              actor: studentActor,
              slug: scheduled.slug,
            })
          )
        );

        expect(hidden.code).not.toBe("ok");
        await expect(
          db.orm.public.Notification.aggregate((a) => ({
            total: a.count(),
          })).then((r) => r.total)
        ).resolves.toBe(0);
        await Promise.all([
          run(dispatchBroadcasts(publishAt)),
          run(dispatchBroadcasts(publishAt)),
        ]);
        await run(dispatchBroadcasts(publishAt));
        await expect(
          db.orm.public.Notification.aggregate((a) => ({
            total: a.count(),
          })).then((r) => r.total)
        ).resolves.toBe(1);
        await expect(
          db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
            (r) => r.total
          )
        ).resolves.toBe(1);

        const visible = await run(
          readStudentAnnouncement({
            actor: studentActor,
            slug: scheduled.slug,
            now: publishAt,
          })
        );

        expect(visible.title).toContain("Upcoming term");
      },
      { isolation: "truncate" }
    );
  });

  it("retries a failed audience write without duplicate deliveries", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);
      const publishAt = new Date(Date.now() + 60_000);

      const scheduled = await run(
        publishBroadcast({
          actor: admin,
          title: "New schedule",
          body: "Review the timetable.",
          important: true,
          audience: "school",
          publishAt,
        })
      );

      const row = await db.orm.public.Announcement.where({
        slug: scheduled.slug,
      }).firstOrThrow();

      const conflict = await db.orm.public.AnnouncementReceipt.create({
        announcementId: row.id,
        userId: BigInt(studentActor.userId),
      });

      const failed = await run(outcomeOf(dispatchBroadcasts(publishAt)));
      expect(failed.code).not.toBe("ok");
      await expect(
        db.orm.public.Notification.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
      await db.orm.public.AnnouncementReceipt.where({
        id: conflict.id,
      }).deleteFirst();
      await expect(run(dispatchBroadcasts(publishAt))).resolves.toBe(1);
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(1);
    });
  });

  it("records inbox thread and message audits in write order", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);

      const mentor = await db.orm.public.User.create({
        email: "mentor@example.test",
        role: "adviser",
        slug: "mentor",
        givenName: "M",
        surname: "Teacher",
        name: "M Teacher",
        institutionId: BigInt(admin.scopeId ?? 0),
        status: "active",
      });

      const { termId, programId } =
        await db.orm.public.Enrollment.firstOrThrow();

      await db.orm.public.AdviserAssignment.create({
        slug: "mentor-assignment",
        adviserId: mentor.id,
        assignedById: BigInt(admin.userId),
        termId,
        programId,
      });
      await db.orm.public.Announcement.where(all()).updateAndCount({
        authorId: mentor.id,
        scopeType: "program",
        termId,
        programId,
      });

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

      const rows = await db.orm.public.AuditLog.where((x) =>
        x.action.in(["inbox.thread.start", "inbox.message.send"])
      )
        .orderBy((x) => x.id.asc())
        .all();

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
            audienceId: String(mentor.id),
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

  it("limits global failed notice counts to the Admin role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);

      await seedFailedNotice(db, admin.userId);

      const adminCounts = await run(readNoticeCounts({ actor: admin }));

      const studentCounts = await run(
        readNoticeCounts({ actor: studentActor })
      );

      expect({
        adminFailed: adminCounts.failed,
        studentFailed: studentCounts.failed,
      }).toStrictEqual({
        adminFailed: 1,
        studentFailed: 0,
      });
    });
  });

  it("restricts global notice lists and retries to the Admin role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);
      const source = await seedFailedNotice(db, admin.userId);

      const failed = await run(
        outcomeOf(listFailedNotices({ actor: studentActor }))
      );

      const listed = await run(
        outcomeOf(listNoticesByStatus({ actor: studentActor, status: null }))
      );

      const retried = await run(
        outcomeOf(retryNotice({ actor: studentActor, id: source.slug, now }))
      );

      expect([failed, listed, retried]).toStrictEqual([
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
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

      const rows = await db.orm.public.AuditLog.where({
        action: "notice.resend",
      }).all();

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
