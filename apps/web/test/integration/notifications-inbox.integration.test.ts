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

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const seedStudentContext = async (db: Database) => {
  const { actor: admin, institutionId } = await seedAdmin(db);

  const student = await db.user.create({
    data: {
      email: "sofia@test.local",
      givenName: "Sofia",
      institutionId: BigInt(institutionId),
      name: "Sofia Student",
      role: "student",
      slug: "inbox-student",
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
      slug: "inbox-term",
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
      slug: "inbox-program",
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: "inbox-section",
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: "inbox-enrollment",
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  const mentor = await db.user.create({
    data: {
      email: "mentor@example.test",
      role: "adviser",
      slug: "mentor",
      givenName: "M",
      surname: "Teacher",
      name: "M Teacher",
      institutionId: BigInt(institutionId),
      status: "active",
    },
  });

  const adviser: Actor = {
    ...admin,
    userId: String(mentor.id),
    role: "adviser",
  };

  await db.adviserAssignment.create({
    data: {
      slug: "mentor-assignment",
      adviserId: mentor.id,
      assignedById: BigInt(admin.userId),
      termId: term.id,
      programId: program.id,
    },
  });
  await db.announcement.create({
    data: {
      authorId: mentor.id,
      termId: term.id,
      programId: program.id,
      body: "Announcement body",
      publishAt: new Date("2026-05-01T00:00:00.000Z"),
      scopeType: "program",
      slug: "inbox-announcement",
      status: "published",
      title: "Inbox announcement",
    },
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
      await db.announcement.updateMany({
        data: {
          authorId: BigInt(admin.userId),
          scopeType: "system_wide",
          programId: null,
          termId: null,
        },
      });
      const result = await run(startInquiry(studentActor, new Date()));
      expect(result.kind).toBe("unavailable");
      await expect(db.threadMessage.count()).resolves.toBe(0);
      await expect(db.communicationThread.count()).resolves.toBe(0);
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

      const other = await db.user.create({
        data: {
          email: "peer@example.test",
          name: "Peer",
          givenName: "A",
          surname: "Peer",
          slug: "peer",
          role: "student",
          status: "active",
          institutionId: BigInt(studentActor.scopeId ?? 0),
        },
      });

      const read = (actor: Actor) =>
        readInboxThread({ actor, threadSlug, now });

      const peer = await run(
        outcomeOf(read({ ...studentActor, userId: String(other.id) }))
      );

      expect(peer.code).not.toBe("ok");

      const deniedSend = async (actor: Actor) =>
        run(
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
      await expect(db.threadMessage.count()).resolves.toBe(1);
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
        run(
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

      const replacement = await db.user.create({
        data: {
          name: "New Adviser",
          givenName: "New",
          surname: "Adviser",
          slug: "replacement",
          email: "replacement@example.test",
          role: "adviser",
          status: "active",
          institutionId: BigInt(studentActor.scopeId ?? 0),
        },
      });

      const { programId, termId, assignedById } =
        await db.adviserAssignment.findFirstOrThrow();

      await db.adviserAssignment.updateMany({
        data: { status: "superseded", revokedAt: now },
      });
      await db.adviserAssignment.create({
        data: {
          slug: "new-assignment",
          adviserId: replacement.id,
          termId,
          programId,
          assignedById,
        },
      });
      const denied = await deniedSend(adviser);
      expect(denied.code).not.toBe("ok");

      const inherited = await run(
        outcomeOf(read({ ...adviser, userId: String(replacement.id) }))
      );

      expect(inherited.code).not.toBe("ok");
      await expect(db.threadMessage.count()).resolves.toBe(1);

      const revoked = await run(outcomeOf(read(adviser)));
      expect(revoked.code).not.toBe("ok");
    });
  });

  it("returns one duplicate result for concurrent sends with the same nonce", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const [first, second] = await Promise.allSettled([run(send), run(send)]);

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

      const rows = await db.threadMessage.findMany({
        where: { slug: "msg-concurrent-nonce" },
      });

      expect(rows).toHaveLength(1);

      const audits = await db.auditLog.findMany({
        where: {
          action: "inbox.message.send",
          entitySlug: "msg-concurrent-nonce",
        },
      });

      expect(audits).toHaveLength(1);
    });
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

      const thread = await db.communicationThread.findUniqueOrThrow({
        select: { id: true },
        where: { slug: threadSlug },
      });

      const threadId = String(thread.id);

      await db.threadMessage.create({
        data: {
          body: "First incoming message",
          createdAt: firstIncomingAt,
          senderId: BigInt(adviser.userId),
          slug: "msg-inbox-incoming-1",
          threadId: BigInt(threadId),
        },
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
                  await db.threadMessage.create({
                    data: {
                      body: "Message arriving between list and mark",
                      createdAt: interleavedAt,
                      senderId: BigInt(adviser.userId),
                      slug: "msg-inbox-incoming-2",
                      threadId: BigInt(threadId),
                    },
                    select: { id: true },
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

      const participantAfterRead = await db.threadParticipant.findFirstOrThrow({
        where: {
          threadId: BigInt(threadId),
          userId: BigInt(studentActor.userId),
        },
      });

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
        await db.threadParticipant.findFirstOrThrow({
          where: {
            threadId: BigInt(threadId),
            userId: BigInt(studentActor.userId),
          },
        });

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

  it("returns every student notification beyond 500 rows", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { studentActor } = await seedStudentContext(db);
      const total = 505;
      const base = Date.parse("2026-05-01T00:00:00.000Z");

      await db.notification.createMany({
        data: Array.from({ length: total }, (...[, index]) => ({
          body: `Notice body ${index}`,
          createdAt: new Date(base + index * 1000),
          notificationType: "deadline",
          recipientId: BigInt(studentActor.userId),
          slug: `notice-bulk-${index}`,
          title: `Notice ${index}`,
        })),
      });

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
