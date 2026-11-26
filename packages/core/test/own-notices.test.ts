/**
 * A signed-in user reads and marks only the own notices.
 * The rows are inserted directly so the read sees a real table.
 */
import type { Database } from "@catalyst-v2/db";
import { describe, expect, it } from "vitest";

import {
  listOwnNotices,
  markNoticesRead,
} from "../src/modules/notifications/notifications.public";
import { withTestDatabase } from "./harness/database";
import { seedWorkflow } from "./harness/workflow-fixtures";

const seedNotice = (
  db: Database,
  input: { template: string; userId: string; createdAt: Date }
) =>
  db.notification.create({
    data: {
      createdAt: input.createdAt,
      payload: { variables: {} },
      recipientEmail: `${input.userId}@test.local`,
      status: "sent",
      template: input.template,
      userId: input.userId,
    },
    select: { id: true },
  });

describe("the own notices", () => {
  it("lists only the own rows, newest first", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      const other = await db.user.create({
        data: {
          email: `other-${crypto.randomUUID()}@test.local`,
          emailVerified: true,
          id: `user-${crypto.randomUUID()}`,
          name: "Other Person",
          state: "active",
        },
        select: { id: true },
      });

      await seedNotice(db, {
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: seed.student.userId,
      });
      await seedNotice(db, {
        createdAt: new Date("2026-11-02T00:00:00.000Z"),
        template: "student_narrative_accepted",
        userId: seed.student.userId,
      });
      await seedNotice(db, {
        createdAt: new Date("2026-11-03T00:00:00.000Z"),
        template: "student_war_returned",
        userId: other.id,
      });

      const rows = await run(listOwnNotices({ actor: seed.student }));

      expect(rows).toHaveLength(2);
      expect(rows.map((row) => row.template)).toStrictEqual([
        "student_narrative_accepted",
        "student_war_recorded",
      ]);
      expect(rows.every((row) => row.userId === seed.student.userId)).toBe(
        true
      );
      expect(rows.every((row) => row.readAt === null)).toBe(true);
    }));

  it("respects the limit and the unread filter", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      await seedNotice(db, {
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: seed.student.userId,
      });
      const read = await seedNotice(db, {
        createdAt: new Date("2026-11-02T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: seed.student.userId,
      });
      await db.notification.update({
        data: { readAt: new Date("2026-11-02T01:00:00.000Z") },
        where: { id: read.id },
      });

      const limited = await run(
        listOwnNotices({ actor: seed.student, limit: 1 })
      );
      expect(limited).toHaveLength(1);
      expect(limited[0]?.id).toBe(read.id);

      const unread = await run(
        listOwnNotices({ actor: seed.student, unreadOnly: true })
      );
      expect(unread).toHaveLength(1);
      expect(unread[0]?.readAt).toBeNull();
    }));

  it("marks the own rows read and leaves another user's row alone", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      const other = await db.user.create({
        data: {
          email: `other-${crypto.randomUUID()}@test.local`,
          emailVerified: true,
          id: `user-${crypto.randomUUID()}`,
          name: "Other Person",
          state: "active",
        },
        select: { id: true },
      });
      const own = await seedNotice(db, {
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: seed.student.userId,
      });
      const foreign = await seedNotice(db, {
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: other.id,
      });

      const now = new Date("2026-11-05T08:00:00.000Z");
      const marked = await run(markNoticesRead({ actor: seed.student, now }));

      expect(marked).toBe(1);
      const ownRow = await db.notification.findUnique({
        where: { id: own.id },
      });
      expect(ownRow?.readAt).toStrictEqual(now);
      const foreignRow = await db.notification.findUnique({
        where: { id: foreign.id },
      });
      expect(foreignRow?.readAt).toBeNull();

      const unread = await run(
        listOwnNotices({ actor: seed.student, unreadOnly: true })
      );
      expect(unread).toHaveLength(0);
    }));

  it("marks nothing a second time", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);
      await seedNotice(db, {
        createdAt: new Date("2026-11-01T00:00:00.000Z"),
        template: "student_war_recorded",
        userId: seed.student.userId,
      });

      const first = await run(
        markNoticesRead({ actor: seed.student, now: new Date() })
      );
      const second = await run(
        markNoticesRead({ actor: seed.student, now: new Date() })
      );

      expect(first).toBe(1);
      expect(second).toBe(0);
    }));
});
