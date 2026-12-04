import type { Database } from "@catalyst-v2/db";
import {
  listFailedNotices,
  listNoticesByStatus,
  readNoticeCounts,
  retryNotice,
} from "@core/modules/notifications/notifications.public";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const now = new Date("2026-11-20T09:00:00.000Z");

const outcomeCode = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const createNotice = async (
  db: Database,
  input: {
    error?: string | null;
    status: "failed" | "queued" | "sent";
    userId: string;
  }
) =>
  await db.notification.create({
    data: {
      error: input.error ?? null,
      payload: { variables: { studentId: "12345678" } },
      recipientEmail: "admin@test.local",
      status: input.status,
      template: "admin_data_request",
      userId: input.userId,
    },
  });

describe("notifications module", () => {
  it("lists the failed notices and counts what the admin has not read", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      await createNotice(db, {
        error: "bad address",
        status: "failed",
        userId: seed.adminActor.userId,
      });
      await createNotice(db, {
        status: "sent",
        userId: seed.adminActor.userId,
      });

      const counts = await run(readNoticeCounts({ actor: seed.adminActor }));
      expect(counts.failed).toBe(1);
      expect(counts.unread).toBe(2);

      const failed = await run(
        listFailedNotices({ actor: seed.adminActor, limit: 5 })
      );

      expect(failed).toHaveLength(1);
      expect([
        failed[0]?.error,
        failed[0]?.subject?.includes("New data request"),
      ]).toStrictEqual(["bad address", true]);

      const sent = await run(
        listNoticesByStatus({ actor: seed.adminActor, status: "sent" })
      );

      expect(sent).toHaveLength(1);
    });
  });

  it("resends a failed notice as a new row and keeps the failed row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const failed = await createNotice(db, {
        error: "bad address",
        status: "failed",
        userId: seed.adminActor.userId,
      });

      const resent = await run(
        retryNotice({ actor: seed.adminActor, id: failed.id, now })
      );

      expect(resent.id).not.toBe(failed.id);
      expect(resent).toMatchObject({
        recipientEmail: "admin@test.local",
        status: "queued",
      });

      const rows = await db.notification.findMany({
        where: { recipientEmail: "admin@test.local" },
      });

      expect(rows).toHaveLength(2);
      const kept = rows.find((row) => row.id === failed.id);
      expect(kept?.status).toBe("failed");

      const audit = await db.auditEvent.findMany({
        where: { action: "notice.resend" },
      });

      expect(audit[0]).toMatchObject({
        metadata: {
          noticeId: resent.id,
          previousNoticeId: failed.id,
        },
        outcome: "done",
        targetId: seed.adminActor.userId,
        targetType: "user",
      });
    });
  });

  it("sends only a failed notice again", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const sent = await createNotice(db, {
        status: "sent",
        userId: seed.adminActor.userId,
      });

      const code = await run(
        outcomeCode(retryNotice({ actor: seed.adminActor, id: sent.id, now }))
      );

      expect(code).toBe("CONFLICT");

      const rows = await db.notification.findMany({
        where: { recipientEmail: "admin@test.local" },
      });

      expect(rows).toHaveLength(1);

      const missing = await run(
        outcomeCode(
          retryNotice({ actor: seed.adminActor, id: "missing-notice", now })
        )
      );

      expect(missing).toBe("NOT_FOUND");
    });
  });
});
