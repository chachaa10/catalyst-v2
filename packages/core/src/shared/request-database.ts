import { AsyncLocalStorage } from "node:async_hooks";

import type { Database, DatabaseConfig } from "@catalyst-v2/db";
import { createPrismaClient } from "@catalyst-v2/db";

export {
  CONCURRENCY_LIMITS,
  RATE_LIMITS,
  acquireConcurrencySlot,
  clearRateLimit,
  consumeRateLimit,
  readRateLimit,
  releaseConcurrencySlot,
} from "@catalyst-v2/db";

export type {
  ConcurrencyLease,
  ConcurrencyLimit,
  RateLimitRule,
  RateLimitState,
} from "@catalyst-v2/db";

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
