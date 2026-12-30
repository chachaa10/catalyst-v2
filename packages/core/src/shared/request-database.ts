import { AsyncLocalStorage } from "node:async_hooks";

import type { Database, DatabaseConfig } from "@catalyst-v2/db";
import { createPrismaClient } from "@catalyst-v2/db";

export { RATE_LIMITS, consumeRateLimit } from "@catalyst-v2/db";

export type { RateLimitRule, RateLimitState } from "@catalyst-v2/db";

const requestDatabase = new AsyncLocalStorage<Database>();

export const createDatabase = (config: DatabaseConfig) =>
  createPrismaClient(config);

export const withRequestDatabase = async <A>(
  database: Database,
  use: () => Promise<A>
) => {
  try {
    return await requestDatabase.run(database, use);
  } finally {
    await database.close();
  }
};

export const currentRequestDatabase = () => requestDatabase.getStore();
