import { createPrismaClient } from "@db/index";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { guardTestDatabase, testDatabaseUrl } from "./env";

const url = testDatabaseUrl();

const db = createPrismaClient({ DATABASE_URL: url });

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

  it("refuses a database outside the test prefix", () => {
    const development = "postgresql://postgres:postgres@localhost:5432/neondb";

    expect(() => guardTestDatabase(development)).toThrow(
      "is not a test database"
    );
  });
});
