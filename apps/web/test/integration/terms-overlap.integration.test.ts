import {
  createTerm,
  getTerm,
  listTerms,
  updateTerm,
} from "@catalyst-v2/core/academics";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const outcomeOf = Effect.fn("test.termOverlapOutcomeOf")(function* outcomeOf<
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

describe("term date overlap", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rejects a new term whose dates overlap an existing term in the same institution", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await run(
        createTerm({
          actor,
          endsAt: "2026-12-31",
          semester: "first",
          startsAt: "2026-08-01",
          state: "planned",
        })
      );

      const outcome = await run(
        outcomeOf(
          createTerm({
            actor,
            endsAt: "2026-12-15",
            semester: "second",
            startsAt: "2026-09-01",
            state: "planned",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "Term dates overlap an existing term.",
      });

      const rows = await run(listTerms({ actor, search: "", state: "all" }));

      expect(rows).toHaveLength(1);
    });
  });

  it("accepts a new term that starts the day after an existing term ends", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await run(
        createTerm({
          actor,
          endsAt: "2026-12-31",
          semester: "first",
          startsAt: "2026-08-01",
          state: "planned",
        })
      );

      const created = await run(
        createTerm({
          actor,
          endsAt: "2027-04-30",
          semester: "second",
          startsAt: "2027-01-01",
          state: "planned",
        })
      );

      expect({
        code: created.code,
        endsAt: created.endsAt.toISOString().slice(0, 10),
        startsAt: created.startsAt.toISOString().slice(0, 10),
      }).toStrictEqual({
        code: "2026-2027-2nd",
        endsAt: "2027-04-30",
        startsAt: "2027-01-01",
      });

      const rows = await run(listTerms({ actor, search: "", state: "all" }));

      expect(rows.map((row) => row.code).toSorted()).toStrictEqual([
        "2026-2027-1st",
        "2026-2027-2nd",
      ]);
    });
  });

  it("rejects an update that makes a term overlap another term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await run(
        createTerm({
          actor,
          endsAt: "2026-12-31",
          semester: "first",
          startsAt: "2026-08-01",
          state: "planned",
        })
      );

      await run(
        createTerm({
          actor,
          endsAt: "2027-04-30",
          semester: "second",
          startsAt: "2027-01-01",
          state: "planned",
        })
      );

      const outcome = await run(
        outcomeOf(
          updateTerm({
            actor,
            endsAt: "2027-01-31",
            id: first.id,
            semester: "first",
            startsAt: "2026-10-01",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "Term dates overlap an existing term.",
      });

      const unchanged = await run(getTerm({ actor, id: first.id }));

      expect({
        endsAt: unchanged?.endsAt.toISOString().slice(0, 10),
        startsAt: unchanged?.startsAt.toISOString().slice(0, 10),
      }).toStrictEqual({
        endsAt: "2026-12-31",
        startsAt: "2026-08-01",
      });
    });
  });

  it("accepts an update that moves a term next to another term", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const term = await run(
        createTerm({
          actor,
          endsAt: "2026-12-31",
          semester: "first",
          startsAt: "2026-08-01",
          state: "planned",
        })
      );

      const updated = await run(
        updateTerm({
          actor,
          endsAt: "2027-04-30",
          id: term.id,
          semester: "second",
          startsAt: "2027-01-01",
        })
      );

      expect({
        endsAt: updated.endsAt.toISOString().slice(0, 10),
        startsAt: updated.startsAt.toISOString().slice(0, 10),
      }).toStrictEqual({
        endsAt: "2027-04-30",
        startsAt: "2027-01-01",
      });

      const detail = await run(getTerm({ actor, id: updated.id }));

      expect({
        code: detail?.code,
        endsAt: detail?.endsAt.toISOString().slice(0, 10),
        startsAt: detail?.startsAt.toISOString().slice(0, 10),
      }).toStrictEqual({
        code: "2026-2027-2nd",
        endsAt: "2027-04-30",
        startsAt: "2027-01-01",
      });
    });
  });

  it("accepts an update that keeps a term on its own dates", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const term = await run(
        createTerm({
          actor,
          endsAt: "2026-12-31",
          semester: "first",
          startsAt: "2026-08-01",
          state: "planned",
        })
      );

      const updated = await run(
        updateTerm({
          actor,
          endsAt: "2026-12-31",
          id: term.id,
          semester: "first",
          startsAt: "2026-08-01",
        })
      );

      expect(updated.id).toBe(term.id);

      const detail = await run(getTerm({ actor, id: term.id }));

      expect({
        code: detail?.code,
        endsAt: detail?.endsAt.toISOString().slice(0, 10),
        startsAt: detail?.startsAt.toISOString().slice(0, 10),
      }).toStrictEqual({
        code: "2026-2027-1st",
        endsAt: "2026-12-31",
        startsAt: "2026-08-01",
      });
    });
  });
});
