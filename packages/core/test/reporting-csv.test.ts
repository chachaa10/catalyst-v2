import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  decideWar,
  submitSignedWar,
} from "../src/modules/placements/placements.public";
import {
  exportOjtAggregate,
  ojtAggregateHeader,
  readOjtAggregate,
} from "../src/modules/reporting/reporting.public";
import { withTestDatabase } from "./harness/database";
import { seedDocument, seedLivePlacement } from "./harness/workflow-fixtures";

const now = new Date("2026-11-26T09:00:00.000Z");

const totalsCells = (totals: {
  active: number;
  completed: number;
  ended: number;
  placements: number;
  recordedMinutes: number;
}) => [
  String(totals.placements),
  String(totals.active),
  String(totals.completed),
  String(totals.ended),
  String(totals.recordedMinutes),
];

describe("admin OJT CSV", () => {
  it("holds the same total as the screen aggregate", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const signed = await seedDocument(db, {
        fileName: "war.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const war = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "7".repeat(64),
          documentId: signed.id,
          weekStart: "2026-11-02T00:00:00.000Z",
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: war.id,
        })
      );

      const aggregate = await run(readOjtAggregate({ actor: seed.adminActor }));
      const csv = await run(
        exportOjtAggregate({ actor: seed.adminActor, now })
      );

      expect(csv.exportedAt).toBe(now.toISOString());
      expect(csv.filename).toBe("ojt-aggregate-2026-11-26.csv");
      expect(csv.header).toEqual([...ojtAggregateHeader]);
      // One program row, one term row, and the total row.
      expect(csv.rows).toHaveLength(
        aggregate.byProgram.length + aggregate.byTerm.length + 1
      );
      const programRow = csv.rows[0] ?? [];
      expect(programRow.slice(0, 2)).toEqual(["Program", "BSCE"]);
      expect(programRow.slice(2, 7)).toEqual(totalsCells(aggregate.totals));
      expect(programRow[7]).toBe("600");
      const termRow = csv.rows[1] ?? [];
      expect(termRow[0]).toBe("Term");
      expect(termRow.slice(2, 7)).toEqual(totalsCells(aggregate.totals));
      const totalRow = csv.rows.at(-1) ?? [];
      expect(totalRow.slice(0, 2)).toEqual(["Total", "All programs"]);
      expect(totalRow.slice(2, 7)).toEqual(totalsCells(aggregate.totals));
      const text = csv.rows.flat().join(",");
      expect(text).not.toContain("Sam Student");
      expect(text).not.toContain("student-");
      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, targetType: true },
        where: { action: "report.export" },
      });
      expect(audits).toEqual([{ actorRole: "admin", targetType: "report" }]);
    }));

  it("keeps an adviser out of the export", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });

      const outcome = await run(
        exportOjtAggregate({ actor: seed.adviserActor, now }).pipe(
          Effect.match({
            onFailure: (error) => error.code,
            onSuccess: () => "done",
          })
        )
      );

      expect(outcome).toBe("FORBIDDEN");
      expect(
        await db.auditEvent.count({ where: { action: "report.export" } })
      ).toBe(0);
    }));
});

describe("admin OJT status filter", () => {
  it("filters the counts and the minutes, and the CSV matches the read", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedLivePlacement(db, { targetMinutes: 600 });
      const signed = await seedDocument(db, {
        fileName: "war-filter.pdf",
        ownerId: seed.placementId,
        ownerType: "placement",
        type: "weekly_report",
        uploadedById: seed.student.userId,
      });
      const war = await run(
        submitSignedWar({
          actor: seed.student,
          contentSha256: "8".repeat(64),
          documentId: signed.id,
          weekStart: "2026-10-05T00:00:00.000Z",
        })
      );
      await run(
        decideWar({
          actor: seed.adviserActor,
          decision: "record",
          recordedMinutes: 600,
          submissionId: war.id,
        })
      );
      await db.placement.update({
        data: { status: "completed" },
        where: { id: seed.placementId },
      });

      const all = await run(readOjtAggregate({ actor: seed.adminActor }));
      const completed = await run(
        readOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "completed" },
        })
      );
      const active = await run(
        readOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "active" },
        })
      );

      expect(all.totals).toEqual({
        active: 0,
        completed: 1,
        ended: 0,
        placements: 1,
        recordedMinutes: 600,
      });
      expect(completed.totals).toEqual(all.totals);
      expect(active.totals).toEqual({
        active: 0,
        completed: 0,
        ended: 0,
        placements: 0,
        recordedMinutes: 0,
      });

      const csv = await run(
        exportOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "completed" },
          now,
        })
      );
      expect(csv.filename).toBe("ojt-aggregate-2026-11-26-completed.csv");
      const programRow = csv.rows[0] ?? [];
      expect(programRow.slice(2, 7)).toEqual(totalsCells(completed.totals));
      const totalRow = csv.rows.at(-1) ?? [];
      expect(totalRow.slice(2, 7)).toEqual(totalsCells(completed.totals));
      const emptyActive = await run(
        exportOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "active" },
          now,
        })
      );
      expect((emptyActive.rows.at(-1) ?? []).slice(2, 7)).toEqual([
        "0",
        "0",
        "0",
        "0",
        "0",
      ]);
    }));
});
