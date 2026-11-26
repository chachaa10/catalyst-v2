/**
 * The notice email step. The core owns the state machine, so these tests hand
 * it a recording transport and a refusing one through the app layer.
 */
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";

import type { NoticeMessage } from "../src/modules/notifications/notifications.public";
import {
  NoticeMailer,
  badAddressReason,
  deliverNoticeOutbox,
  queueAdminNotice,
  sendQueuedNotices,
} from "../src/modules/notifications/notifications.public";
import { unavailableError } from "../src/shared/errors";
import { withTestDatabase } from "./harness/database";
import { seedMinimum } from "./harness/fixtures";

const recordingMailer = (sent: NoticeMessage[]) =>
  Layer.succeed(
    NoticeMailer,
    NoticeMailer.of({
      send: (message) =>
        Effect.sync(() => {
          sent.push(message);
        }),
    })
  );

const refusingMailer = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: () => Effect.fail(unavailableError("The SMTP server refused it.")),
  })
);

const seedQueuedNotice = (
  db: Database,
  input: { email: string; template: string; userId: string }
) =>
  db.notification.create({
    data: {
      payload: { variables: { week: "7" } },
      recipientEmail: input.email,
      status: "queued",
      template: input.template,
      userId: input.userId,
    },
    select: { id: true },
  });

const rowOf = (db: Database, id: string) =>
  db.notification.findUniqueOrThrow({ where: { id } });

describe("the notice email", () => {
  it("sends a queued notice and records the send", () => {
    const sent: NoticeMessage[] = [];
    return withTestDatabase(
      async ({ db, run }) => {
        const seed = await seedMinimum(db);
        const created = await seedQueuedNotice(db, {
          email: "maria@lcc.edu.ph",
          template: "student_war_recorded",
          userId: seed.adminActor.userId,
        });

        const result = await run(sendQueuedNotices({ now: new Date() }));

        expect(result).toStrictEqual({ failed: 0, sent: 1 });
        expect(sent).toHaveLength(1);
        expect(sent[0]?.to).toBe("maria@lcc.edu.ph");
        expect(sent[0]?.subject).toBe("Your WAR for week 7 was recorded");
        expect(sent[0]?.text).toContain("week 7");

        const row = await rowOf(db, created.id);
        expect(row.status).toBe("sent");
        expect(row.sentAt).not.toBeNull();
        expect(row.attempts).toBe(1);
        expect(row.error).toBeNull();
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("records a refused send with the reason", () =>
    withTestDatabase(
      async ({ db, run }) => {
        const seed = await seedMinimum(db);
        const created = await seedQueuedNotice(db, {
          email: "maria@lcc.edu.ph",
          template: "student_war_recorded",
          userId: seed.adminActor.userId,
        });

        const result = await run(sendQueuedNotices({ now: new Date() }));

        expect(result).toStrictEqual({ failed: 1, sent: 0 });
        const row = await rowOf(db, created.id);
        expect(row.status).toBe("failed");
        expect(row.error).toBe("The SMTP server refused it.");
        expect(row.sentAt).toBeNull();
      },
      { noticeMailer: refusingMailer }
    ));

  it("refuses a bad address without a send", () => {
    const sent: NoticeMessage[] = [];
    return withTestDatabase(
      async ({ db, run }) => {
        const seed = await seedMinimum(db);
        const created = await seedQueuedNotice(db, {
          email: "not-an-address",
          template: "student_war_recorded",
          userId: seed.adminActor.userId,
        });

        const result = await run(sendQueuedNotices({ now: new Date() }));

        expect(result).toStrictEqual({ failed: 1, sent: 0 });
        expect(sent).toStrictEqual([]);
        const row = await rowOf(db, created.id);
        expect(row.status).toBe("failed");
        expect(row.error).toBe(badAddressReason);
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("sends only the queued rows", () => {
    const sent: NoticeMessage[] = [];
    return withTestDatabase(
      async ({ db, run }) => {
        const seed = await seedMinimum(db);
        const queued = await seedQueuedNotice(db, {
          email: "maria@lcc.edu.ph",
          template: "student_narrative_accepted",
          userId: seed.adminActor.userId,
        });
        const alreadySent = await seedQueuedNotice(db, {
          email: "jose@lcc.edu.ph",
          template: "student_narrative_accepted",
          userId: seed.adminActor.userId,
        });
        await db.notification.update({
          data: { sentAt: new Date(), status: "sent" },
          where: { id: alreadySent.id },
        });

        await run(sendQueuedNotices({ now: new Date() }));

        expect(sent.map((message) => message.to)).toStrictEqual([
          "maria@lcc.edu.ph",
        ]);
        const queuedRow = await rowOf(db, queued.id);
        const sentRow = await rowOf(db, alreadySent.id);
        expect(queuedRow.status).toBe("sent");
        expect(sentRow.attempts).toBe(0);
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("sends the notice that the outbox drain creates", () => {
    const sent: NoticeMessage[] = [];
    return withTestDatabase(
      async ({ db, run }) => {
        const seed = await seedMinimum(db);
        const now = new Date();

        await run(
          queueAdminNotice({
            availableAt: now,
            recipient: {
              email: "admin@lcc.edu.ph",
              userId: seed.adminActor.userId,
            },
            relatedId: null,
            relatedType: null,
            template: "admin_membership_request",
            variables: {
              company: "Northwind Systems",
              employer: "Roberto Cruz",
            },
          })
        );
        await run(deliverNoticeOutbox({ now }));
        const result = await run(sendQueuedNotices({ now }));

        expect(result.sent).toBe(1);
        expect(sent[0]?.subject).toBe(
          "New membership request: Roberto Cruz for Northwind Systems"
        );
        expect(sent[0]?.text).toContain("asks to join Northwind Systems");
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });
});
