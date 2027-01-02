import { setTimeout as delay } from "node:timers/promises";

import { createPrismaClient } from "@db/index";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { guardTestDatabase, testDatabaseUrl } from "./env";

const url = testDatabaseUrl();

const db = createPrismaClient({ DATABASE_URL: url });

const backendPid = async (client: Pick<typeof db, "query" | "raw">) => {
  const [row] = await client.query(
    client.raw.sql`SELECT pg_backend_pid()::integer AS pid`
      .returnsRow({ pid: "pg/int4@1" })
      .build()
  );

  if (row === undefined) {
    throw new Error("The backend pid query returned no row.");
  }

  return row.pid;
};

describe("the integration test database", () => {
  afterAll(async () => {
    await db.close();
  });

  it("connects to a migrated database with no seed rows", async () => {
    await expect(
      db.orm.public.Institution.aggregate((a) => ({ total: a.count() })).then(
        (r) => r.total
      )
    ).resolves.toBe(0);
  });

  it("recovers after a pooled backend session is terminated", async () => {
    const before = await backendPid(db);
    const admin = createPrismaClient({ DATABASE_URL: url });

    try {
      const [terminated] = await admin.query(
        admin.raw.sql`SELECT pg_terminate_backend(${before})::boolean AS ok`
          .returnsRow({ ok: "pg/bool@1" })
          .build()
      );

      expect(terminated).toStrictEqual({ ok: true });
    } finally {
      await admin.close();
    }

    await expect
      .poll(async () => {
        try {
          return await backendPid(db);
        } catch {
          return before;
        }
      })
      .not.toBe(before);

    const [row] = await db.query(
      db.raw.sql`SELECT 1::integer AS ok`
        .returnsRow({ ok: "pg/int4@1" })
        .build()
    );

    expect(row).toStrictEqual({ ok: 1 });
  });

  it("runs concurrent transactions on separate pooled connections", async () => {
    const pids: number[] = [];

    const results = await Promise.allSettled([
      db.transaction(async (tx) => {
        pids.push(await backendPid(tx));
        await delay(50);

        return "committed";
      }),
      db.transaction(async (tx) => {
        pids.push(await backendPid(tx));
        await delay(50);

        throw new Error("rollback");
      }),
    ]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("rejected");
    expect(new Set(pids).size).toBe(2);

    const [row] = await db.query(
      db.raw.sql`SELECT 1::integer AS ok`
        .returnsRow({ ok: "pg/int4@1" })
        .build()
    );

    expect(row).toStrictEqual({ ok: 1 });
  });

  it("refuses a database outside the test prefix", () => {
    const development = "postgresql://postgres:postgres@localhost:5432/neondb";

    expect(() => guardTestDatabase(development)).toThrow(
      "is not a test database"
    );
  });
});
