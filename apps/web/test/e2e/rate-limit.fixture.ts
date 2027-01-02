import { createPrismaClient } from "@catalyst-v2/db";
import * as playwright from "@playwright/test";

import { e2eDatabaseUrl, guardE2eDatabase } from "./env";

export const { expect } = playwright;

export const resetRateLimits = async () => {
  const db = createPrismaClient({
    DATABASE_URL: guardE2eDatabase(e2eDatabaseUrl()),
  });

  try {
    await db.execute(
      db.raw.sql`DELETE FROM "rate_limits"`.affectedCount().build()
    );
  } finally {
    await db.close();
  }
};

export const test = playwright.test.extend<{ resetRateLimits: undefined }>({
  resetRateLimits: [
    async ({ baseURL }, use) => {
      if (baseURL === undefined) {
        throw new Error("The e2e base URL is not configured.");
      }

      await resetRateLimits();
      await use(undefined);
    },
    { auto: true },
  ],
});
