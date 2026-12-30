import {
  archiveTerm,
  createTerm,
  getTerm,
  listTerms,
  restoreTerm,
  setTermState,
  updateTerm,
} from "@catalyst-v2/core/academics";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

describe("term lifecycle through the academics facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("updates dates and semester and regenerates name and code", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const updated = await run(
        updateTerm({
          actor,
          endsAt: "2028-05-31",
          id: created.id,
          semester: "second",
          startsAt: "2028-01-11",
        })
      );

      expect({
        code: updated.code,
        endsAt: updated.endsAt.toISOString().slice(0, 10),
        name: updated.name,
        startsAt: updated.startsAt.toISOString().slice(0, 10),
        state: updated.state,
      }).toStrictEqual({
        code: "2027-2028-2nd",
        endsAt: "2028-05-31",
        name: "2027-2028 A.Y. Second Semester",
        startsAt: "2028-01-11",
        state: "planned",
      });

      const detail = await run(getTerm({ actor, id: updated.id }));

      expect({
        code: detail?.code,
        endsAt: detail?.endsAt.toISOString().slice(0, 10),
        id: detail?.id,
        name: detail?.name,
        startsAt: detail?.startsAt.toISOString().slice(0, 10),
        state: detail?.state,
      }).toStrictEqual({
        code: "2027-2028-2nd",
        endsAt: "2028-05-31",
        id: updated.id,
        name: "2027-2028 A.Y. Second Semester",
        startsAt: "2028-01-11",
        state: "planned",
      });
    });
  });

  it("rejects creating an active term before cohort setup", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const outcome = await run(
        outcomeOf(
          createTerm({
            actor,
            endsAt: "2027-12-18",
            semester: "first",
            startsAt: "2027-08-16",
            state: "active",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message:
          "Create the term as planned, then configure its cohorts before activation.",
      });
      await expect(
        db.orm.public.AcademicTerm.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
    });
  });

  it("moves a term planned to active to closed and rejects a move out of closed", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const active = await run(
        setTermState({
          actor,
          id: created.id,
          note: "",
          state: "active",
        })
      );

      const activeDetail = await run(getTerm({ actor, id: created.id }));

      const activeRows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "active" })
      );

      const plannedRows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "planned" })
      );

      expect({
        activeIds: activeRows.map((row) => row.id),
        plannedCount: plannedRows.length,
        returnedState: active.state,
        storedState: activeDetail?.state,
      }).toStrictEqual({
        activeIds: [created.id],
        plannedCount: 0,
        returnedState: "active",
        storedState: "active",
      });

      const closed = await run(
        setTermState({
          actor,
          id: created.id,
          note: "",
          state: "closed",
        })
      );

      const closedDetail = await run(getTerm({ actor, id: created.id }));

      const closedRows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "closed" })
      );

      expect({
        closedIds: closedRows.map((row) => row.id),
        returnedState: closed.state,
        storedState: closedDetail?.state,
      }).toStrictEqual({
        closedIds: [created.id],
        returnedState: "closed",
        storedState: "closed",
      });

      const outcome = await run(
        outcomeOf(
          setTermState({
            actor,
            id: created.id,
            note: "",
            state: "active",
          })
        )
      );

      const afterInvalid = await run(getTerm({ actor, id: created.id }));

      expect({
        outcome,
        storedState: afterInvalid?.state,
      }).toStrictEqual({
        outcome: {
          code: "CONFLICT",
          message: "Cannot move a term from closed to active.",
        },
        storedState: "closed",
      });
    });
  });

  it("archives a term out of the default list and restores it back", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const archived = await run(
        archiveTerm({ actor, id: created.id, reason: "Superseded." })
      );

      const detail = await run(getTerm({ actor, id: created.id }));

      const defaultRows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "all" })
      );

      const archivedRows = await run(
        listTerms({
          actor,
          archive: "archived",
          search: "2027-2028-1st",
          state: "all",
        })
      );

      const allRows = await run(
        listTerms({
          actor,
          archive: "all",
          search: "2027-2028-1st",
          state: "all",
        })
      );

      expect({
        allIds: allRows.map((row) => row.id),
        archivedIds: archivedRows.map((row) => row.id),
        defaultCount: defaultRows.length,
        detailArchived: detail?.archivedAt !== null,
        detailName: detail?.name,
        returnedArchived: archived.archivedAt !== null,
        returnedId: archived.id,
      }).toStrictEqual({
        allIds: [created.id],
        archivedIds: [created.id],
        defaultCount: 0,
        detailArchived: true,
        detailName: "2027-2028 A.Y. First Semester",
        returnedArchived: true,
        returnedId: created.id,
      });

      const restored = await run(
        restoreTerm({ actor, id: created.id, reason: "Restored." })
      );

      const listedRows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "all" })
      );

      const restoredDetail = await run(getTerm({ actor, id: created.id }));

      expect({
        detailArchivedAt: restoredDetail?.archivedAt,
        listedIds: listedRows.map((row) => row.id),
        returnedArchived: restored.archivedAt !== null,
        returnedId: restored.id,
      }).toStrictEqual({
        detailArchivedAt: null,
        listedIds: [created.id],
        returnedArchived: false,
        returnedId: created.id,
      });
    });
  });

  it("filters terms by name fragment, by code, and by state", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const second = await run(
        createTerm({
          actor,
          endsAt: "2029-05-31",
          semester: "second",
          startsAt: "2029-01-11",
          state: "planned",
        })
      );

      await run(
        setTermState({ actor, id: second.id, note: "", state: "active" })
      );

      const byName = await run(
        listTerms({ actor, search: "Second Semester", state: "all" })
      );

      const byNameFragment = await run(
        listTerms({ actor, search: "2027-2028 A.Y. First", state: "all" })
      );

      const byFirstCode = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "all" })
      );

      const bySecondCode = await run(
        listTerms({ actor, search: "2028-2029-2nd", state: "all" })
      );

      const plannedRows = await run(
        listTerms({ actor, search: "", state: "planned" })
      );

      const activeRows = await run(
        listTerms({ actor, search: "", state: "active" })
      );

      const allRows = await run(listTerms({ actor, search: "", state: "all" }));

      expect({
        active: activeRows.map((row) => ({ code: row.code, state: row.state })),
        allCodes: allRows.map((row) => row.code),
        byFirstCode: byFirstCode.map((row) => row.id),
        byName: byName.map((row) => row.code),
        byNameFragment: byNameFragment.map((row) => row.code),
        bySecondCode: bySecondCode.map((row) => row.id),
        planned: plannedRows.map((row) => ({
          code: row.code,
          state: row.state,
        })),
      }).toStrictEqual({
        active: [{ code: "2028-2029-2nd", state: "active" }],
        allCodes: ["2028-2029-2nd", "2027-2028-1st"],
        byFirstCode: [first.id],
        byName: ["2028-2029-2nd"],
        byNameFragment: ["2027-2028-1st"],
        bySecondCode: [second.id],
        planned: [{ code: "2027-2028-1st", state: "planned" }],
      });
    });
  });

  it("rejects an update with an invalid start date and leaves the term unchanged", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      const outcome = await run(
        outcomeOf(
          updateTerm({
            actor,
            endsAt: "2028-05-31",
            id: created.id,
            semester: "second",
            startsAt: "not-a-date",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Enter valid start and end dates.",
      });

      const detail = await run(getTerm({ actor, id: created.id }));

      expect({
        code: detail?.code,
        endsAt: detail?.endsAt.toISOString().slice(0, 10),
        name: detail?.name,
        startsAt: detail?.startsAt.toISOString().slice(0, 10),
        state: detail?.state,
      }).toStrictEqual({
        code: "2027-2028-1st",
        endsAt: "2027-12-18",
        name: "2027-2028 A.Y. First Semester",
        startsAt: "2027-08-16",
        state: "planned",
      });
    });
  });
});
