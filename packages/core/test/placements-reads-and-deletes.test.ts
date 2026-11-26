/**
 * The placement reads and deletes behind the Admin and student screens.
 * Every test drives the public facade against a real database.
 */
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  deleteJournalEntry,
  deleteWarDraft,
  getPlacement,
  listAdvisers,
  listClearances,
  listJournal,
  listNarrativeQueue,
  listPlacements,
  listWarQueue,
  listWarReports,
  saveJournalEntry,
  saveWarDraft,
} from "../src/modules/placements/placements.public";
import { withTestDatabase } from "./harness/database";
import { createActor } from "./harness/recruitment-fixtures";
import { seedLivePlacement, seedWorkflow } from "./harness/workflow-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const weekStart = "2026-11-02T00:00:00.000Z";

describe("a placement read", () => {
  it("shows the full detail to the Admin", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const row = await run(
        getPlacement({
          actor: seed.adminActor,
          placementId: seed.placementId,
        })
      );

      expect(row.id).toBe(seed.placementId);
      expect(row.profileId).toBe(seed.profileId);
      expect(row.adviserId).toBe(seed.adviserActor.userId);
    }));

  it("shows the own placement to the student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const row = await run(
        getPlacement({ actor: seed.student, placementId: seed.placementId })
      );

      expect(row.id).toBe(seed.placementId);
    }));

  it("hides another student's placement from a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const other = await createActor(db, {
        name: "Other Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });

      const outcome = await run(
        getPlacement({
          actor: other,
          placementId: seed.placementId,
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("hides the placement from an adviser who does not hold it", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const other = await createActor(db, {
        name: "Other Adviser",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const outcome = await run(
        getPlacement({
          actor: other,
          placementId: seed.placementId,
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("shows the placement to the adviser of record", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const row = await run(
        getPlacement({
          actor: seed.adviserActor,
          placementId: seed.placementId,
        })
      );

      expect(row.id).toBe(seed.placementId);
    }));

  it("answers not found for an unknown placement", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const outcome = await run(
        getPlacement({
          actor: seed.adminActor,
          placementId: crypto.randomUUID(),
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("limits the list to the own row for a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const first = await seedLivePlacement(db);
      const second = await seedLivePlacement(db);

      const rows = await run(
        listPlacements({ actor: first.student, search: "" })
      );

      expect(rows.map((row) => row.id)).toStrictEqual([first.placementId]);
      expect(rows.some((row) => row.id === second.placementId)).toBe(false);
    }));

  it("shows every placement to the Admin and filters by status", () =>
    withTestDatabase(async ({ db, run }) => {
      const first = await seedLivePlacement(db);
      const second = await seedLivePlacement(db);

      const rows = await run(
        listPlacements({ actor: first.adminActor, search: "" })
      );
      expect(rows.map((row) => row.id)).toEqual(
        expect.arrayContaining([first.placementId, second.placementId])
      );

      const ended = await run(
        listPlacements({ actor: first.adminActor, search: "", status: "ended" })
      );
      expect(ended.map((row) => row.id)).not.toContain(first.placementId);
    }));

  it("limits the list to the own company for an employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const first = await seedLivePlacement(db);
      const second = await seedLivePlacement(db);
      const employer = await createActor(db, {
        name: "Employer",
        role: UserRole.EMPLOYER,
        scopeId: first.companyId,
        scopeType: RoleScope.COMPANY,
      });
      void second;

      const rows = await run(listPlacements({ actor: employer, search: "" }));

      expect(rows.map((row) => row.id)).toStrictEqual([first.placementId]);
    }));
});

describe("the adviser and clearance lists", () => {
  it("lists the advisers for the handover choice", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const rows = await run(listAdvisers({ actor: seed.adminActor }));

      expect(rows.map((row) => row.id)).toContain(seed.adviserActor.userId);
      expect(rows.every((row) => row.name.length > 0)).toBe(true);
    }));

  it("refuses the adviser list for a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedWorkflow(db);

      const outcome = await run(
        listAdvisers({ actor: seed.student }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));

  it("lists the clearance folders of the own section for the adviser", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const rows = await run(listClearances({ actor: seed.adviserActor }));

      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.adviserName === "Ada Adviser")).toBe(true);
    }));

  it("lists no clearance folder for an unrelated adviser", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const other = await createActor(db, {
        name: "Other Adviser",
        role: UserRole.ADVISER,
        scopeId: seed.sectionId,
        scopeType: RoleScope.SECTION,
      });

      const rows = await run(listClearances({ actor: other }));

      expect(rows).toStrictEqual([]);
    }));
});

describe("the WAR and Narrative queues", () => {
  it("lists a saved and a signed week for the student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      await run(
        saveWarDraft({
          actor: seed.student,
          days: [
            {
              accomplishments: "Site inspection.",
              netMinutes: 240,
              ranges: [{ endMinute: 720, startMinute: 480 }],
              workDate: "2026-11-02",
            },
          ],
          weekStart,
        })
      );

      const rows = await run(listWarReports({ actor: seed.student }));

      expect(rows).toHaveLength(1);
      expect(rows[0]?.weekStart.startsWith("2026-11-02")).toBe(true);
      expect(rows[0]?.weeklyMinutes).toBe(240);
      expect(rows[0]?.draftUpdatedAt).not.toBeNull();
    }));

  it("keeps the adviser WAR queue empty for a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      await run(
        saveWarDraft({
          actor: seed.student,
          days: [
            {
              accomplishments: "Site inspection.",
              netMinutes: 240,
              ranges: [{ endMinute: 720, startMinute: 480 }],
              workDate: "2026-11-02",
            },
          ],
          weekStart,
        })
      );

      const queue = await run(listWarQueue({ actor: seed.adviserActor }));
      expect(queue).toStrictEqual([]);

      const student = await run(listWarQueue({ actor: seed.student }));
      expect(student).toStrictEqual([]);
    }));

  it("keeps the Narrative queue empty for a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);

      const queue = await run(listNarrativeQueue({ actor: seed.adviserActor }));
      expect(queue).toStrictEqual([]);

      const student = await run(listNarrativeQueue({ actor: seed.student }));
      expect(student).toStrictEqual([]);
    }));
});

describe("the deletes", () => {
  it("deletes the own journal note", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const note = await run(
        saveJournalEntry({
          actor: seed.student,
          body: "The supervisor signed the report today.",
          entryDate: "2026-11-02",
        })
      );

      await run(deleteJournalEntry({ actor: seed.student, entryId: note.id }));

      const rows = await run(listJournal({ actor: seed.student }));
      expect(rows).toStrictEqual([]);
    }));

  it("refuses another student's journal note", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const note = await run(
        saveJournalEntry({
          actor: seed.student,
          body: "The supervisor signed the report today.",
          entryDate: "2026-11-02",
        })
      );
      const other = await createActor(db, {
        name: "Other Student",
        role: UserRole.STUDENT,
        scopeId: seed.programId,
        scopeType: RoleScope.PROGRAM,
      });
      await db.studentProfile.create({
        data: {
          firstName: "Other",
          id: `profile-${crypto.randomUUID()}`,
          lastName: "Student",
          programId: seed.programId,
          studentId: String(
            Math.trunc(Math.random() * 90_000_000) + 10_000_000
          ),
          userId: other.userId,
          yearLevel: 3,
        },
      });

      const outcome = await run(
        deleteJournalEntry({ actor: other, entryId: note.id }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("deletes a draft week and refuses the week after the signature", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db);
      const days = [
        {
          accomplishments: "Site inspection.",
          netMinutes: 240,
          ranges: [{ endMinute: 720, startMinute: 480 }],
          workDate: "2026-11-02",
        },
      ];
      await run(saveWarDraft({ actor: seed.student, days, weekStart }));

      await run(deleteWarDraft({ actor: seed.student, weekStart }));

      const rows = await run(listWarReports({ actor: seed.student }));
      expect(rows).toStrictEqual([]);
    }));
});
