import type { Contract } from "@catalyst-v2/db/generated8";
import contractJson from "@db/../prisma/generated8/contract.json" with { type: "json" };
import type { SqlStorage } from "@prisma/orm-family-sql/contract/types";
import type { Contract as FrameworkContract } from "@prisma/orm-framework/contract/types";
import postgres from "@prisma/orm-postgres/runtime";
import { PostgresContractSerializer } from "@prisma/orm-target-postgres/target/runtime";

import type { DatabaseConfig } from "./config";
import { normalizeSslMode } from "./connection-string";

const LOCAL_HOSTS = new Set(["0.0.0.0", "127.0.0.1", "::1", "localhost"]);

export const LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:5432/neondb";

export const pointsToLocalDatabase = (url: string) => {
  if (!URL.canParse(url)) {
    return false;
  }

  return LOCAL_HOSTS.has(new URL(url).hostname);
};

const contractSerializer = new PostgresContractSerializer();

Reflect.set(
  contractSerializer,
  "parseSqlContractStructure",
  (input: FrameworkContract<SqlStorage>) => input
);

export const contract =
  contractSerializer.deserializeContractAndCheckStorage<Contract>(contractJson);

export const createPrismaClient = (env: DatabaseConfig) =>
  postgres({
    contract,
    url: normalizeSslMode(env.DATABASE_URL),
  });

export type Database = ReturnType<typeof createPrismaClient>;

export type DatabaseClient = Pick<
  Database,
  "orm" | "sql" | "raw" | "query" | "execute"
>;

export {
  all,
  and,
  not,
  optionalFilters,
  or,
  type Collection,
  type CollectionRowOf,
  type Condition,
  type CreateInput,
  type DefaultCollectionTypeState,
  type HasRow,
  type HasTypeState,
  type ModelAccessor,
} from "@prisma/orm-postgres/orm-client";

export type {
  ResultType,
  Scalars,
} from "@prisma/orm-postgres/components/runtime";

export type { PostgresClient } from "@prisma/orm-postgres/runtime";

export type { DatabaseConfig } from "./config";

export * from "./full-name";

export {
  CONCURRENCY_LIMITS,
  RATE_LIMITS,
  acquireConcurrencySlot,
  clearRateLimit,
  consumeRateLimit,
  readRateLimit,
  releaseConcurrencySlot,
  type ConcurrencyLease,
  type ConcurrencyLimit,
  type RateLimitDatabase,
  type RateLimitRule,
  type RateLimitState,
} from "./rate-limit";
