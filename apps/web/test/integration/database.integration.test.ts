import { createPrismaClient } from "@db/index";
import { afterAll, describe, expect, it } from "vitest";

import { guardTestDatabase, testDatabaseUrl } from "./env";

const url = testDatabaseUrl();

const db = createPrismaClient({ DATABASE_URL: url });

describe("the integration test database", () => {
  afterAll(async () => {
    await db.$disconnect();
  });

  it("connects to a migrated database with no seed rows", async () => {
    expect(url).toContain("catalyst_test_");
    await expect(db.institution.count()).resolves.toBe(0);
  });

  it("refuses a database outside the test prefix", () => {
    const development =
      "postgresql://postgres:postgres@localhost:5432/neondb";

    expect(() => guardTestDatabase(development)).toThrow(
      "is not a test database"
    );
  });
});
