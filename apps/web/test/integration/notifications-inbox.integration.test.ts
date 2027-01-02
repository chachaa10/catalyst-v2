import type { Actor } from "@catalyst-v2/core/identity";
import {
  readInboxList,
  listStudentNotices,
  readInboxThread,
  sendInboxMessage,
  startAnnouncementInquiry,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { InboxReadsRepository } from "@core/modules/notifications/application/ports/inbox-reads-repository";
import { InboxWritesRepository } from "@core/modules/notifications/application/ports/inbox-writes-repository";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { all } from "../orm-client";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const seedStudentContext = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);

  const student = await db.orm.public.User.create({
    email: "sofia@test.local",
    givenName: "Sofia",
    institutionId: BigInt(institutionId),
    name: "Sofia Student",
    role: "student",
    slug: "inbox-student",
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
    slug: "inbox-term",
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: BigInt(institutionId),
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "inbox-program",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "inbox-section",
    termId: term.id,
    yearLevel: 3,
  });

  await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "inbox-enrollment",
    status: "enrolled",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  const mentor = await db.orm.public.User.create({
    email: "mentor@example.test",
    role: "adviser",
    slug: "mentor",
    givenName: "M",
    surname: "Teacher",
    name: "M Teacher",
    institutionId: BigInt(institutionId),
    status: "active",
  });

  const adviser: Actor = {
    ...admin,
    userId: String(mentor.id),
    role: "adviser",
  };

  await db.orm.public.AdviserAssignment.create({
    slug: "mentor-assignment",
    adviserId: mentor.id,
    assignedById: BigInt(admin.userId),
    termId: term.id,
    programId: program.id,
  });
  await db.orm.public.Announcement.create({
    authorId: mentor.id,
    termId: term.id,
    programId: program.id,
    body: "Announcement body",
    publishAt: new Date("2026-05-01T00:00:00.000Z"),
    scopeType: "program",
    slug: "inbox-announcement",
    status: "published",
    title: "Inbox announcement",
  });

  const studentActor: Actor = {
    assignmentId: student.slug,
    role: "student",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(student.id),
  };

  return { admin, adviser, studentActor };
};

const startInquiry = (actor: Actor, now: Date) =>
  startAnnouncementInquiry({
    actor,
    announcementSlug: "inbox-announcement",
    body: "Question about the activity",
    messageNonce: "inbox-seed",
    now,
  });

describe("production-active notifications defects", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rejects Admin questions before creating a conversation", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { admin, studentActor } = await seedStudentContext(db);
      await db.orm.public.Announcement.where(all()).updateAndCount({
        authorId: BigInt(admin.userId),
        scopeType: "system_wide",
        programId: null,
        termId: null,
      });
      const result = await run(startInquiry(studentActor, new Date()));
      expect(result.kind).toBe("unavailable");
      await expect(
        db.orm.public.ThreadMessage.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
      await expect(
        db.orm.public.CommunicationThread.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
    });
  });

  it("restricts private replies to the student and current Adviser", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor, adviser } = await seedStudentContext(db);
      const now = new Date();
      const started = await run(startInquiry(studentActor, now));
      expect(started.kind).toBe("thread");

      if (started.kind !== "thread") {
        return;
      }

      const threadSlug = started.value.slug;

      const list = await run(
        readInboxList({
          actor: adviser,
          category: null,
          view: null,
          search: null,
        })
      );

      expect(list.items.map((item) => item.slug)).toStrictEqual([threadSlug]);

      const read = (actor: Actor) =>
        readInboxThread({ actor, threadSlug, now });

      await run(
        sendInboxMessage({
          actor: adviser,
          threadSlug,
          now,
          attachments: [],
          body: "Private answer",
          nonce: "private-answer",
        })
      );
      const studentView = await run(read(studentActor));
      expect(studentView.messages.map((m) => m.body)).toContain(
        "Private answer"
      );
    });
  });

  it("denies another student both read and write access", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor } = await seedStudentContext(db);
      const now = new Date();
      const started = await run(startInquiry(studentActor, now));
      expect(started.kind).toBe("thread");

      if (started.kind !== "thread") {
        return;
      }

      const threadSlug = started.value.slug;

      const other = await db.orm.public.User.create({
        email: "peer@example.test",
        name: "Peer",
        givenName: "A",
        surname: "Peer",
        slug: "peer",
        role: "student",
        status: "active",
        institutionId: BigInt(studentActor.scopeId ?? 0),
      });

      const read = (actor: Actor) =>
        readInboxThread({ actor, threadSlug, now });

      const peer = await run(
        outcomeOf(read({ ...studentActor, userId: String(other.id) }))
      );

      expect(peer.code).not.toBe("ok");

      const deniedSend = async (actor: Actor) =>
        await run(
          outcomeOf(
            sendInboxMessage({
              actor,
              threadSlug,
              body: "Unauthorized message",
              nonce: null,
              attachments: [],
              now,
            })
          )
        );

      const peerSend = await deniedSend({
        ...studentActor,
        userId: String(other.id),
      });

      expect(peerSend.code).not.toBe("ok");
      await expect(
        db.orm.public.ThreadMessage.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(1);
    });
  });

  it("keeps old questions private after reassignment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor, adviser } = await seedStudentContext(db);
      const now = new Date();
      const started = await run(startInquiry(studentActor, now));
      expect(started.kind).toBe("thread");

      if (started.kind !== "thread") {
        return;
      }

      const threadSlug = started.value.slug;

      const read = (actor: Actor) =>
        readInboxThread({ actor, threadSlug, now });

      const deniedSend = async (actor: Actor) =>
        await run(
          outcomeOf(
            sendInboxMessage({
              actor,
              threadSlug,
              body: "Unauthorized message",
              nonce: null,
              attachments: [],
              now,
            })
          )
        );

      const replacement = await db.orm.public.User.create({
        name: "New Adviser",
        givenName: "New",
        surname: "Adviser",
        slug: "replacement",
        email: "replacement@example.test",
        role: "adviser",
        status: "active",
        institutionId: BigInt(studentActor.scopeId ?? 0),
      });

      const { programId, termId, assignedById } =
        await db.orm.public.AdviserAssignment.firstOrThrow();

      await db.orm.public.AdviserAssignment.where(all()).updateAndCount({
        status: "superseded",
        revokedAt: now,
      });
      await db.orm.public.AdviserAssignment.create({
        slug: "new-assignment",
        adviserId: replacement.id,
        termId,
        programId,
        assignedById,
      });
      const denied = await deniedSend(adviser);
      expect(denied.code).not.toBe("ok");

      const inherited = await run(
        outcomeOf(read({ ...adviser, userId: String(replacement.id) }))
      );

      expect(inherited.code).not.toBe("ok");
      await expect(
        db.orm.public.ThreadMessage.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(1);

      const revoked = await run(outcomeOf(read(adviser)));
      expect(revoked.code).not.toBe("ok");
    });
  });

  it("returns one duplicate result for concurrent sends with the same nonce", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const { studentActor } = await seedStudentContext(db);
        const now = new Date("2026-06-01T10:00:00.000Z");

        const started = await run(startInquiry(studentActor, now));

        expect(started.kind).toBe("thread");

        if (started.kind !== "thread") {
          return;
        }

        const send = sendInboxMessage({
          actor: studentActor,
          attachments: [],
          body: "Concurrent reply",
          nonce: "concurrent-nonce",
          now,
          threadSlug: started.value.slug,
        });

        const [first, second] = await Promise.allSettled([
          run(send),
          run(send),
        ]);

        expect([first.status, second.status]).toStrictEqual([
          "fulfilled",
          "fulfilled",
        ]);

        if (first.status !== "fulfilled" || second.status !== "fulfilled") {
          return;
        }

        expect(
          [first.value.duplicate, second.value.duplicate].toSorted(
            (left, right) => Number(left) - Number(right)
          )
        ).toStrictEqual([false, true]);

        const rows = await db.orm.public.ThreadMessage.where({
          slug: "msg-concurrent-nonce",
        }).all();

        expect(rows).toHaveLength(1);

        const audits = await db.orm.public.AuditLog.where({
          action: "inbox.message.send",
          entitySlug: "msg-concurrent-nonce",
        }).all();

        expect(audits).toHaveLength(1);
      },
      { isolation: "truncate" }
    );
  });

  it("does not lose a message arriving during read or move lastReadAt backwards", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { adviser, studentActor } = await seedStudentContext(db);
      const seedAt = new Date("2026-06-01T09:00:00.000Z");
      const firstIncomingAt = new Date("2026-06-01T10:00:00.000Z");
      const interleavedAt = new Date("2026-06-01T11:00:00.000Z");
      const readAt = new Date("2026-06-01T12:00:00.000Z");
      const earlierAt = new Date("2026-06-01T08:00:00.000Z");

      const started = await run(startInquiry(studentActor, seedAt));

      expect(started.kind).toBe("thread");

      if (started.kind !== "thread") {
        return;
      }

      const threadSlug = started.value.slug;

      const thread = await db.orm.public.CommunicationThread.where({
        slug: threadSlug,
      })
        .select("id")
        .firstOrThrow();

      const threadId = String(thread.id);

      await db.orm.public.ThreadMessage.create({
        body: "First incoming message",
        createdAt: firstIncomingAt,
        senderId: BigInt(adviser.userId),
        slug: "msg-inbox-incoming-1",
        threadId: BigInt(threadId),
      });

      const readWithInterleavedMessage = Effect.gen(
        function* readWithInterleavedMessage() {
          const reads = yield* InboxReadsRepository;

          const intercepted = {
            ...reads,
            listInboxMessages: (input: { threadId: string }) =>
              Effect.gen(function* listInboxMessages() {
                const messages = yield* reads.listInboxMessages(input);

                yield* Effect.promise(async () => {
                  await db.orm.public.ThreadMessage.select("id").create({
                    body: "Message arriving between list and mark",
                    createdAt: interleavedAt,
                    senderId: BigInt(adviser.userId),
                    slug: "msg-inbox-incoming-2",
                    threadId: BigInt(threadId),
                  });
                });

                return messages;
              }),
          };

          return yield* readInboxThread({
            actor: studentActor,
            now: readAt,
            threadSlug,
          }).pipe(Effect.provideService(InboxReadsRepository, intercepted));
        }
      );

      const view = await run(readWithInterleavedMessage);

      expect(view.messages.map((message) => message.body)).not.toContain(
        "Message arriving between list and mark"
      );

      const afterRead = await run(
        Effect.gen(function* afterRead() {
          const reads = yield* InboxReadsRepository;

          return yield* reads.findInboxThread({
            threadSlug,
            userId: studentActor.userId,
          });
        })
      );

      const participantAfterRead = await db.orm.public.ThreadParticipant.where({
        threadId: BigInt(threadId),
        userId: BigInt(studentActor.userId),
      }).firstOrThrow();

      expect(participantAfterRead.lastReadAt).toStrictEqual(firstIncomingAt);

      await run(
        Effect.gen(function* markEarlier() {
          const writes = yield* InboxWritesRepository;

          return yield* writes.markInboxThreadRead({
            now: earlierAt,
            threadId,
            userId: studentActor.userId,
          });
        })
      );

      const participantAfterEarlierMark =
        await db.orm.public.ThreadParticipant.where({
          threadId: BigInt(threadId),
          userId: BigInt(studentActor.userId),
        }).firstOrThrow();

      expect(participantAfterEarlierMark.lastReadAt).toStrictEqual(
        firstIncomingAt
      );

      const afterEarlierMark = await run(
        Effect.gen(function* afterEarlierMark() {
          const reads = yield* InboxReadsRepository;

          return yield* reads.findInboxThread({
            threadSlug,
            userId: studentActor.userId,
          });
        })
      );

      expect({
        afterEarlierMark: afterEarlierMark?.unreadCount,
        afterRead: afterRead?.unreadCount,
      }).toStrictEqual({ afterEarlierMark: 1, afterRead: 1 });
    });
  });

  it("batches unread counts and order across several announcement threads", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor, adviser } = await seedStudentContext(db);
      const firstAnnouncement = await db.orm.public.Announcement.where({
        slug: "inbox-announcement",
      }).firstOrThrow();

      await db.orm.public.Announcement.create({
        authorId: firstAnnouncement.authorId,
        body: "Second announcement body",
        programId: firstAnnouncement.programId,
        publishAt: new Date("2026-05-02T00:00:00.000Z"),
        scopeType: "program",
        slug: "inbox-announcement-two",
        status: "published",
        termId: firstAnnouncement.termId,
        title: "Second announcement",
      });

      const firstStart = await run(
        startAnnouncementInquiry({
          actor: studentActor,
          announcementSlug: "inbox-announcement",
          body: "First question",
          messageNonce: "inbox-first-question",
          now: new Date("2026-06-01T09:00:00.000Z"),
        })
      );
      const secondStart = await run(
        startAnnouncementInquiry({
          actor: studentActor,
          announcementSlug: "inbox-announcement-two",
          body: "Second question",
          messageNonce: "inbox-second-question",
          now: new Date("2026-06-01T10:00:00.000Z"),
        })
      );

      expect([firstStart.kind, secondStart.kind]).toStrictEqual([
        "thread",
        "thread",
      ]);

      if (firstStart.kind !== "thread" || secondStart.kind !== "thread") {
        return;
      }

      await run(
        sendInboxMessage({
          actor: adviser,
          attachments: [],
          body: "Answer to the second question",
          nonce: "inbox-second-answer",
          now: new Date("2026-06-01T11:00:00.000Z"),
          threadSlug: secondStart.value.slug,
        })
      );

      const list = await run(
        readInboxList({
          actor: studentActor,
          category: null,
          search: null,
          view: null,
        })
      );
      const unread = await run(
        readInboxList({
          actor: studentActor,
          category: null,
          search: null,
          view: "unread",
        })
      );

      expect(
        list.items.map((item) => ({
          slug: item.slug,
          unreadCount: item.unreadCount,
        }))
      ).toStrictEqual([
        { slug: secondStart.value.slug, unreadCount: 1 },
        { slug: firstStart.value.slug, unreadCount: 0 },
      ]);
      expect(unread.items.map((item) => item.slug)).toStrictEqual([
        secondStart.value.slug,
      ]);
    });
  });

  it("batches existing thread lookups with the same audience rules", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor, adviser } = await seedStudentContext(db);
      const started = await run(
        startInquiry(studentActor, new Date("2026-06-01T09:00:00.000Z"))
      );

      expect(started.kind).toBe("thread");

      if (started.kind !== "thread") {
        return;
      }

      const announcement = await db.orm.public.Announcement.where({
        slug: "inbox-announcement",
      }).firstOrThrow();
      const weeklyThread = await db.orm.public.CommunicationThread.create({
        createdById: BigInt(studentActor.userId),
        slug: "inbox-weekly-thread",
        subjectId: 999n,
        subjectSlug: "inbox-weekly-report",
        subjectType: "weekly_report",
        threadParticipants: (relation) =>
          relation.create([
            { userId: BigInt(studentActor.userId) },
            { userId: BigInt(adviser.userId) },
          ]),
      });
      const announcementInput = {
        audienceId: adviser.userId,
        subjectId: String(announcement.id),
        subjectType: "announcement",
      };
      const weeklyInput = {
        audienceId: adviser.userId,
        subjectId: "999",
        subjectType: "weekly_report",
      };

      const outcome = await run(
        Effect.gen(function* lookupThreads() {
          const reads = yield* InboxReadsRepository;
          const batched = yield* reads.findInboxThreadsForSubjects({
            actorId: studentActor.userId,
            subjects: [
              announcementInput,
              weeklyInput,
              { ...weeklyInput, audienceId: "999999" },
              { ...weeklyInput, subjectId: "998" },
            ],
          });
          const singleAnnouncement = yield* reads.findInboxThreadBySubject({
            ...announcementInput,
            userId: studentActor.userId,
          });
          const singleWeekly = yield* reads.findInboxThreadBySubject({
            ...weeklyInput,
            userId: studentActor.userId,
          });

          return { batched, singleAnnouncement, singleWeekly };
        })
      );

      expect(outcome).toStrictEqual({
        batched: [
          { slug: started.value.slug, status: "open" },
          { slug: weeklyThread.slug, status: "open" },
          null,
          null,
        ],
        singleAnnouncement: { slug: started.value.slug, status: "open" },
        singleWeekly: { slug: weeklyThread.slug, status: "open" },
      });
    });
  });

  it("returns every student notification beyond 500 rows", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor } = await seedStudentContext(db);
      const total = 505;
      const base = Date.parse("2026-05-01T00:00:00.000Z");

      await db.orm.public.Notification.createAll(
        Array.from({ length: total }, (...[, index]) => ({
          body: `Notice body ${index}`,
          createdAt: new Date(base + index * 1000),
          notificationType: "deadline",
          recipientId: BigInt(studentActor.userId),
          slug: `notice-bulk-${index}`,
          title: `Notice ${index}`,
        }))
      );

      const result = await run(
        listStudentNotices({
          actor: studentActor,
          category: null,
          from: null,
          search: null,
          to: null,
          view: null,
        })
      );

      expect(result.items).toHaveLength(total);
      expect(result.items.map((item) => item.id)).toContain("notice-bulk-0");
      expect(result.unreadCount).toBe(total);
    });
  });
});
