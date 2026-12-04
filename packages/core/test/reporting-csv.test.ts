import {
  decideWar,
  submitSignedWar,
} from "@core/modules/placements/placements.public";
import {
  exportOjtAggregate,
  ojtAggregateHeader,
  readOjtAggregate,
} from "@core/modules/reporting/reporting.public";
import { withTestDatabase } from "@core/test/harness/database";
import {
  seedDocument,
  seedLivePlacement,
} from "@core/test/harness/workflow.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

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
  it("holds the same total as the screen aggregate", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      expect({
        exportedAt: csv.exportedAt,
        filename: csv.filename,
        header: csv.header,
        rowCount: csv.rows.length,
      }).toStrictEqual({
        exportedAt: now.toISOString(),
        filename: "ojt-aggregate-2026-11-26.csv",
        header: [...ojtAggregateHeader],
        rowCount: aggregate.byProgram.length + aggregate.byTerm.length + 1,
      });

      const programRow = csv.rows[0] ?? [];
      const termRow = csv.rows[1] ?? [];
      const totalRow = csv.rows.at(-1) ?? [];

      expect({
        program: {
          minutes: programRow[7],
          prefix: programRow.slice(0, 2),
          totals: programRow.slice(2, 7),
        },
        term: { label: termRow[0], totals: termRow.slice(2, 7) },
        total: {
          prefix: totalRow.slice(0, 2),
          totals: totalRow.slice(2, 7),
        },
      }).toStrictEqual({
        program: {
          minutes: "600",
          prefix: ["Program", "BSCE"],
          totals: totalsCells(aggregate.totals),
        },
        term: {
          label: "Term",
          totals: totalsCells(aggregate.totals),
        },
        total: {
          prefix: ["Total", "All programs"],
          totals: totalsCells(aggregate.totals),
        },
      });

      const text = csv.rows.flat().join(",");
      expect({
        student: text.includes("Sam Student"),
        studentId: text.includes("student-"),
      }).toStrictEqual({ student: false, studentId: false });

      const audits = await db.auditEvent.findMany({
        select: { actorRole: true, targetType: true },
        where: { action: "report.export" },
      });

      expect(audits).toStrictEqual([
        { actorRole: "admin", targetType: "report" },
      ]);
    });
  });

  it("keeps an adviser out of the export", async () => {
    await withTestDatabase(async ({ db, run }) => {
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
      await expect(
        db.auditEvent.count({ where: { action: "report.export" } })
      ).resolves.toBe(0);
    });
  });
});

describe("admin OJT status filter", () => {
  it("filters the counts and the minutes, and the CSV matches the read", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const emptyTotals = {
        active: 0,
        completed: 0,
        ended: 0,
        placements: 0,
        recordedMinutes: 0,
      };

      expect({
        active: active.totals,
        all: all.totals,
        completed: completed.totals,
      }).toStrictEqual({
        active: emptyTotals,
        all: {
          ...emptyTotals,
          completed: 1,
          placements: 1,
          recordedMinutes: 600,
        },
        completed: {
          active: 0,
          completed: 1,
          ended: 0,
          placements: 1,
          recordedMinutes: 600,
        },
      });

      const csv = await run(
        exportOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "completed" },
          now,
        })
      );

      const programRow = csv.rows[0] ?? [];
      const totalRow = csv.rows.at(-1) ?? [];

      expect({
        filename: csv.filename,
        programTotals: programRow.slice(2, 7),
        totalTotals: totalRow.slice(2, 7),
      }).toStrictEqual({
        filename: "ojt-aggregate-2026-11-26-completed.csv",
        programTotals: totalsCells(completed.totals),
        totalTotals: totalsCells(completed.totals),
      });

      const emptyActive = await run(
        exportOjtAggregate({
          actor: seed.adminActor,
          filter: { status: "active" },
          now,
        })
      );

      expect((emptyActive.rows.at(-1) ?? []).slice(2, 7)).toStrictEqual([
        "0",
        "0",
        "0",
        "0",
        "0",
      ]);
    });
  });
});
