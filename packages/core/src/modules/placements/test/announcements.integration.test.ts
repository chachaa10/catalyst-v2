import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  listAdviserAnnouncements,
  listSectionAnnouncements,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "@core/modules/placements/placements.public";
import { withTestDatabase } from "@core/test/harness/database";
import { createActor } from "@core/test/harness/recruitment.fixture";
import { seedLivePlacement } from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const messageOf = <A, E extends { message: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.message,
      onSuccess: () => "done",
    })
  );

const notice = (overrides: Record<string, string> = {}) => ({
  body: "Bring the signed WAR to the hours check on Friday afternoon.",
  sectionCourseId: "",
  title: "Hours check on Friday",
  ...overrides,
});

const announcementResultSchema = z.object({
  adviserName: z.string(),
  body: z.string(),
  id: z.string(),
  removedAt: z.string().nullish(),
  sectionCourseCode: z.string(),
  status: z.string(),
  title: z.string(),
});

const announcementResultsSchema = z.array(announcementResultSchema);

const announcementPayloadSchema = z.object({
  template: z.string(),
  variables: z.record(z.string(), z.string()),
});

describe("announcements", () => {
  it("lets the adviser post a notice that the student reads", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const posted = announcementResultSchema.parse(
        await run(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      expect({
        adviserName: posted.adviserName,
        sectionCourseCode: posted.sectionCourseCode,
        status: posted.status,
        title: posted.title,
      }).toStrictEqual({
        adviserName: "Ada Adviser",
        sectionCourseCode: "BSCE3A",
        status: "posted",
        title: "Hours check on Friday",
      });

      const studentRows = announcementResultsSchema.parse(
        await run(listSectionAnnouncements({ actor: seed.student }))
      );

      expect(studentRows.map((row) => row.id)).toStrictEqual([posted.id]);

      const adviserRows = announcementResultsSchema.parse(
        await run(listAdviserAnnouncements({ actor: seed.adviserActor }))
      );

      expect(adviserRows.map((row) => row.id)).toStrictEqual([posted.id]);

      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, outcome: true },
        where: { action: "announcement.post", targetId: posted.id },
      });

      expect(audits).toStrictEqual([{ actorRole: "adviser", outcome: "done" }]);

      const notices = await db.outboxEvent.findMany({
        select: { payload: true },
      });

      const payload = announcementPayloadSchema.safeParse(notices[0]?.payload);

      expect(payload.success ? payload.data : null).toStrictEqual({
        template: "student_announcement",
        variables: {
          sectionCode: "BSCE3A",
          title: "Hours check on Friday",
        },
      });
    });
  });

  it("refuses another adviser and writes a denial row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const stranger = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const outcome = await run(
        codeOf(
          postAnnouncement({
            actor: stranger,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
      await expect(db.announcement.count()).resolves.toBe(0);

      const denials = await db.auditEvent.findMany({
        select: { action: true, outcome: true, reason: true },
        where: { actorId: stranger.userId },
      });

      expect(denials).toStrictEqual([
        {
          action: "announcement.create",
          outcome: "denied",
          reason: "out of scope",
        },
      ]);
    });
  });

  it("removes the notice from the student board and keeps the row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const posted = announcementResultSchema.parse(
        await run(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      const noReason = await run(
        codeOf(
          removeAnnouncement({
            actor: seed.adviserActor,
            announcementId: posted.id,
            reason: "  no  ",
          })
        )
      );

      expect(noReason).toBe("VALIDATION");

      const removed = announcementResultSchema.parse(
        await run(
          removeAnnouncement({
            actor: seed.adviserActor,
            announcementId: posted.id,
            reason: "The hours check moved to the next week.",
          })
        )
      );

      expect({
        hasRemovedAt: removed.removedAt !== null,
        status: removed.status,
      }).toStrictEqual({ hasRemovedAt: true, status: "removed" });

      const studentRows = announcementResultsSchema.parse(
        await run(listSectionAnnouncements({ actor: seed.student }))
      );

      const adviserRows = announcementResultsSchema.parse(
        await run(listAdviserAnnouncements({ actor: seed.adviserActor }))
      );

      expect({
        adviserCount: adviserRows.length,
        adviserStatus: adviserRows[0]?.status,
        studentCount: studentRows.length,
      }).toStrictEqual({
        adviserCount: 1,
        adviserStatus: "removed",
        studentCount: 0,
      });

      const row = await db.announcement.findUniqueOrThrow({
        select: { removedAt: true, status: true },
        where: { id: posted.id },
      });

      expect({
        hasRemovedAt: row.removedAt !== null,
        status: row.status,
      }).toStrictEqual({ hasRemovedAt: true, status: "removed" });

      const audits = await db.auditEvent.findMany({
        select: { actorId: true, reason: true },
        where: { action: "announcement.remove", targetId: posted.id },
      });

      expect(audits).toStrictEqual([
        {
          actorId: seed.adviserActor.userId,
          reason: "The hours check moved to the next week.",
        },
      ]);
    });
  });

  it("refuses a student on the post and on the removal", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const post = await run(
        codeOf(
          postAnnouncement({
            actor: seed.student,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      const remove = await run(
        codeOf(
          removeAnnouncement({
            actor: seed.student,
            announcementId: "announcement-1",
            reason: "The student cannot remove a notice.",
          })
        )
      );

      expect(post).toBe("FORBIDDEN");
      expect(remove).toBe("FORBIDDEN");
      await expect(db.announcement.count()).resolves.toBe(0);
    });
  });

  it("refuses a blank title or body", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const blankTitle = await run(
        codeOf(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
            title: "  ",
          })
        )
      );

      const blankBody = await run(
        codeOf(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            body: " short ",
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      expect(blankTitle).toBe("VALIDATION");
      expect(blankBody).toBe("VALIDATION");
      await expect(db.announcement.count()).resolves.toBe(0);
    });
  });
});

describe("announcement edits", () => {
  it("records the previous title and keeps the row id", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const posted = announcementResultSchema.parse(
        await run(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      const edited = announcementResultSchema.parse(
        await run(
          updateAnnouncement({
            actor: seed.adviserActor,
            announcementId: posted.id,
            body: "Bring the signed WAR on Thursday. The room changed to Lab 2.",
            title: "Hours check on Thursday",
          })
        )
      );

      expect({
        body: edited.body,
        id: edited.id,
        title: edited.title,
      }).toStrictEqual({
        body: "Bring the signed WAR on Thursday. The room changed to Lab 2.",
        id: posted.id,
        title: "Hours check on Thursday",
      });
      const rows = await db.announcement.count();
      expect(rows).toBe(1);

      const audits = await db.auditEvent.findMany({
        select: { metadata: true, outcome: true },
        where: { action: "announcement.update", targetId: posted.id },
      });

      expect(audits).toStrictEqual([
        {
          metadata: {
            changed: ["title", "body"],
            previousTitle: "Hours check on Friday",
          },
          outcome: "done",
        },
      ]);

      await expect(db.outboxEvent.count()).resolves.toBe(1);

      const studentRows = announcementResultsSchema.parse(
        await run(listSectionAnnouncements({ actor: seed.student }))
      );

      expect(studentRows[0]?.title).toBe("Hours check on Thursday");
    });
  });

  it("refuses an edit with no change and keeps another adviser out", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const posted = announcementResultSchema.parse(
        await run(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      const stranger = await createActor(db, {
        name: "Nina Next",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const unchanged = await run(
        codeOf(
          updateAnnouncement({
            actor: seed.adviserActor,
            announcementId: posted.id,
            title: posted.title,
          })
        )
      );

      const foreign = await run(
        codeOf(
          updateAnnouncement({
            actor: stranger,
            announcementId: posted.id,
            title: "Another title",
          })
        )
      );

      expect(unchanged).toBe("VALIDATION");
      expect(foreign).toBe("NOT_FOUND");

      const row = await db.announcement.findUniqueOrThrow({
        select: { title: true },
        where: { id: posted.id },
      });

      expect(row.title).toBe(posted.title);
    });
  });
});

describe("announcement end time", () => {
  it("refuses an end time before the posting time and writes no row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const past = new Date(Date.now() - 86_400_000).toISOString();

      const outcome = await run(
        messageOf(
          postAnnouncement({
            actor: seed.adviserActor,
            ...notice(),
            endsAt: past,
            sectionCourseId: seed.sectionCourseId,
          })
        )
      );

      expect(outcome).toBe("Enter an end time after the posting time.");
      await expect(db.announcement.count()).resolves.toBe(0);
      await expect(db.outboxEvent.count()).resolves.toBe(0);
    });
  });
});
