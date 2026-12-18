import {
  createTerm,
  getTerm,
  listTerms,
  updateTerm,
} from "@catalyst-v2/core/academics";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<
  A,
  E extends { code: string; message: string },
  R,
>(effect: Effect.Effect<A, E, R>) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => ({ code: error.code, message: error.message }),
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

describe("terms through the academics facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("creates a term with generated identity and reads it back by list and by id", async () => {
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

      expect({
        code: created.code,
        endsAt: created.endsAt.toISOString().slice(0, 10),
        name: created.name,
        startsAt: created.startsAt.toISOString().slice(0, 10),
        state: created.state,
      }).toStrictEqual({
        code: "2027-2028-1st",
        endsAt: "2027-12-18",
        name: "2027-2028 A.Y. First Semester",
        startsAt: "2027-08-16",
        state: "planned",
      });

      const rows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "all" })
      );

      expect(
        rows.map((row) => ({ code: row.code, id: row.id, name: row.name }))
      ).toStrictEqual([
        {
          code: "2027-2028-1st",
          id: created.id,
          name: "2027-2028 A.Y. First Semester",
        },
      ]);

      const detail = await run(getTerm({ actor, id: created.id }));

      expect({
        code: detail?.code,
        id: detail?.id,
        name: detail?.name,
        startsAt: detail?.startsAt.toISOString().slice(0, 10),
        state: detail?.state,
      }).toStrictEqual({
        code: "2027-2028-1st",
        id: created.id,
        name: "2027-2028 A.Y. First Semester",
        startsAt: "2027-08-16",
        state: "planned",
      });
    });
  });

  it("rejects a term with an invalid start date and stores nothing", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const outcome = await run(
        outcomeOf(
          createTerm({
            actor,
            endsAt: "2027-12-18",
            semester: "first",
            startsAt: "not-a-date",
            state: "planned",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Enter valid start and end dates.",
      });

      const rows = await run(
        listTerms({ actor, search: "2027-2028-1st", state: "all" })
      );

      expect(rows).toHaveLength(0);
    });
  });

  it("rejects a term shorter than three months on create and update and accepts the exact boundary", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const createOutcome = await run(
        outcomeOf(
          createTerm({
            actor,
            endsAt: "2028-10-16",
            semester: "first",
            startsAt: "2028-08-16",
            state: "planned",
          })
        )
      );

      expect(createOutcome).toStrictEqual({
        code: "VALIDATION",
        message: "End date must be at least 3 months after the start date.",
      });

      const created = await run(
        createTerm({
          actor,
          endsAt: "2028-11-16",
          semester: "first",
          startsAt: "2028-08-16",
          state: "planned",
        })
      );

      const updateOutcome = await run(
        outcomeOf(
          updateTerm({
            actor,
            endsAt: "2028-11-15",
            id: created.id,
            semester: "first",
            startsAt: "2028-08-16",
          })
        )
      );

      expect(updateOutcome).toStrictEqual({
        code: "VALIDATION",
        message: "End date must be at least 3 months after the start date.",
      });

      const unchanged = await run(getTerm({ actor, id: created.id }));

      expect(unchanged?.endsAt.toISOString().slice(0, 10)).toBe("2028-11-16");

      const updated = await run(
        updateTerm({
          actor,
          endsAt: "2028-11-16",
          id: created.id,
          semester: "first",
          startsAt: "2028-08-16",
        })
      );

      expect(updated.endsAt.toISOString().slice(0, 10)).toBe("2028-11-16");

      const detail = await run(getTerm({ actor, id: created.id }));

      expect(detail?.endsAt.toISOString().slice(0, 10)).toBe("2028-11-16");
    });
  });
});
