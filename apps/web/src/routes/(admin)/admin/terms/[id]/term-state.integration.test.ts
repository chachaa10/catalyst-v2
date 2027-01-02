import { createTerm, setRequiredHours } from "@catalyst-v2/core/academics";
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import type { TestSuite } from "@test/integration/harness";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect, Result } from "effect";
import { createRequestLogger } from "evlog";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

import { testTracing } from "#lib/server/test/tracing.ts";

import { actions } from "./+page.server";

type ActionEvent = Parameters<typeof actions.state>[0];

const bridge = vi.hoisted<{ actor?: Actor; run?: TestSuite["run"] }>(
  () => ({})
);

const modules = vi.hoisted(() => ({
  admin: "#lib/server/admin.server.ts",
  effects: "#lib/server/effect-result.server.ts",
}));

vi.mock(import(modules.admin), () => ({
  requireAdmin: () => ({ actor: bridge.actor }),
}));

vi.mock(import(modules.effects), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    if (bridge.run === undefined) {
      throw new Error("Term detail action test database is not configured.");
    }

    const outcome = await bridge.run(Effect.result(effect));

    return Result.isSuccess(outcome)
      ? { ok: true as const, value: outcome.success }
      : { error: outcome.failure, ok: false as const };
  },
}));

const activateRequest = (id: string) => {
  const url = new URL(`https://catalyst.test/admin/terms/${id}?/state`);

  return {
    cookies: {
      delete() {},
      get: () => "",
      getAll: () => [],
      parse: () => ({ name: "", value: "" }),
      serialize: () => "",
      set() {},
    },
    fetch: globalThis.fetch,
    getClientAddress: () => "127.0.0.1",
    isDataRequest: false,
    isRemoteRequest: false,
    isSubRequest: false,
    locals: { log: createRequestLogger(), session: null },
    params: { id },
    platform: undefined,
    request: new Request(url, {
      body: new URLSearchParams({ state: "active" }),
      method: "POST",
    }),
    route: { id: "/(admin)/admin/terms/[id]" },
    setHeaders() {},
    tracing: testTracing,
    url,
  } satisfies ActionEvent;
};

describe("term detail activation", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("locks configured hours before redirecting from the term detail state POST", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      bridge.actor = actor;
      bridge.run = run;

      const program = await db.orm.public.Program.create({
        abbreviation: "BSIS",
        institutionId: BigInt(institutionId),
        name: "Synthetic Information Systems",
        ojtStartYear: 4,
        slug: "bsis",
        totalYearLevels: 4,
      });

      const term = await run(
        createTerm({
          actor,
          endsAt: "2027-12-18",
          semester: "first",
          startsAt: "2027-08-16",
          state: "planned",
        })
      );

      await run(
        setRequiredHours({
          actor,
          programId: program.slug,
          requiredHours: 486,
          termId: term.id,
        })
      );

      await expect(
        actions.state(activateRequest(term.id))
      ).rejects.toMatchObject({
        location: `/admin/terms/${term.id}`,
        status: 307,
      });

      const row = await db.orm.public.ProgramCohortSettings.include(
        "term",
        (settingsTerm) => settingsTerm.select("status")
      )
        .where({ programId: program.id })
        .where((x) => x.term.some((t) => t.slug.eq(term.id)))
        .firstOrThrow();

      expect({
        locked: row.lockedAt !== null,
        termStatus: row.term?.status ?? null,
      }).toStrictEqual({
        locked: true,
        termStatus: "active",
      });
    });
  });
});
