import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  listAdviserAnnouncements,
  listSectionAnnouncements,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "../src/modules/placements/placements.public";
import { withTestDatabase } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import { seedLivePlacement } from "./harness/workflow-fixtures";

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

describe("announcements", () => {
  it("lets the adviser post a notice that the student reads", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const posted = await run(
        postAnnouncement({
          actor: seed.adviserActor,
          ...notice(),
          sectionCourseId: seed.sectionCourseId,
        })
      );

      expect(posted.title).toBe("Hours check on Friday");
      expect(posted.sectionCourseCode).toBe("BSCE3A");
      expect(posted.status).toBe("posted");
      expect(posted.adviserName).toBe("Ada Adviser");
      const studentRows = await run(
        listSectionAnnouncements({ actor: seed.student })
      );
      expect(studentRows.map((row) => row.id)).toEqual([posted.id]);
      const adviserRows = await run(
        listAdviserAnnouncements({ actor: seed.adviserActor })
      );
      expect(adviserRows.map((row) => row.id)).toEqual([posted.id]);
      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, outcome: true },
        where: { action: "announcement.post", targetId: posted.id },
      });
      expect(audits).toEqual([{ actorRole: "adviser", outcome: "done" }]);
      // The notice points at the board. The email row holds the title only.
      const notices = await db.outboxEvent.findMany({
        select: { payload: true },
      });
      const payload = notices[0]?.payload as {
        template?: string;
        variables?: Record<string, string>;
      };
      expect(payload.template).toBe("student_announcement");
      expect(payload.variables).toEqual({
        sectionCode: "BSCE3A",
        title: "Hours check on Friday",
      });
    }));

  it("refuses another adviser and writes a denial row", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.announcement.count()).toBe(0);
      const denials = await db.auditEvent.findMany({
        select: { action: true, outcome: true, reason: true },
        where: { actorId: stranger.userId },
      });
      expect(denials).toEqual([
        {
          action: "announcement.create",
          outcome: "denied",
          reason: "out of scope",
        },
      ]);
    }));

  it("removes the notice from the student board and keeps the row", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const posted = await run(
        postAnnouncement({
          actor: seed.adviserActor,
          ...notice(),
          sectionCourseId: seed.sectionCourseId,
        })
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

      const removed = await run(
        removeAnnouncement({
          actor: seed.adviserActor,
          announcementId: posted.id,
          reason: "The hours check moved to the next week.",
        })
      );

      expect(removed.status).toBe("removed");
      expect(removed.removedAt).not.toBeNull();
      const studentRows = await run(
        listSectionAnnouncements({ actor: seed.student })
      );
      expect(studentRows).toHaveLength(0);
      const adviserRows = await run(
        listAdviserAnnouncements({ actor: seed.adviserActor })
      );
      // The adviser keeps the removed row in view with its removal state.
      expect(adviserRows).toHaveLength(1);
      expect(adviserRows[0]?.status).toBe("removed");
      const row = await db.announcement.findUniqueOrThrow({
        select: { removedAt: true, status: true },
        where: { id: posted.id },
      });
      expect(row.status).toBe("removed");
      expect(row.removedAt).not.toBeNull();
      const audits = await db.auditEvent.findMany({
        select: { actorId: true, reason: true },
        where: { action: "announcement.remove", targetId: posted.id },
      });
      expect(audits).toEqual([
        {
          actorId: seed.adviserActor.userId,
          reason: "The hours check moved to the next week.",
        },
      ]);
    }));

  it("refuses a student on the post and on the removal", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.announcement.count()).toBe(0);
    }));

  it("refuses a blank title or body", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.announcement.count()).toBe(0);
    }));
});

describe("announcement edits", () => {
  it("records the previous title and keeps the row id", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const posted = await run(
        postAnnouncement({
          actor: seed.adviserActor,
          ...notice(),
          sectionCourseId: seed.sectionCourseId,
        })
      );

      const edited = await run(
        updateAnnouncement({
          actor: seed.adviserActor,
          announcementId: posted.id,
          body: "Bring the signed WAR on Thursday. The room changed to Lab 2.",
          title: "Hours check on Thursday",
        })
      );

      expect(edited.id).toBe(posted.id);
      expect(edited.title).toBe("Hours check on Thursday");
      expect(edited.body).toContain("Lab 2");
      const rows = await db.announcement.count();
      expect(rows).toBe(1);
      const audits = await db.auditEvent.findMany({
        select: { metadata: true, outcome: true },
        where: { action: "announcement.update", targetId: posted.id },
      });
      expect(audits).toEqual([
        {
          metadata: {
            changed: ["title", "body"],
            previousTitle: "Hours check on Friday",
          },
          outcome: "done",
        },
      ]);
      // The edit sends nothing. Only the post queued one notice per student.
      expect(await db.outboxEvent.count()).toBe(1);
      const studentRows = await run(
        listSectionAnnouncements({ actor: seed.student })
      );
      expect(studentRows[0]?.title).toBe("Hours check on Thursday");
    }));

  it("refuses an edit with no change and keeps another adviser out", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const posted = await run(
        postAnnouncement({
          actor: seed.adviserActor,
          ...notice(),
          sectionCourseId: seed.sectionCourseId,
        })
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
    }));
});

describe("announcement end time", () => {
  it("refuses an end time before the posting time and writes no row", () =>
    withTestDatabase(async ({ db, run }) => {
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
      expect(await db.announcement.count()).toBe(0);
      expect(await db.outboxEvent.count()).toBe(0);
    }));
});
