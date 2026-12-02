import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../prisma/generated/client";
import type { DatabaseConfig } from "./config";

const LOCAL_HOSTS = new Set(["0.0.0.0", "127.0.0.1", "::1", "localhost"]);

/**
 * The local Docker Postgres from `docker-compose.yml`. Development, the seed,
 * and the test suite use this. A deploy sets its own value in the hosting
 * environment.
 */
export const LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:5432/neondb";

/** True when the URL points to a database on the local machine. */
export const pointsToLocalDatabase = (url: string): boolean => {
  if (!URL.canParse(url)) {
    return false;
  }

  return LOCAL_HOSTS.has(new URL(url).hostname);
};

/**
 * Create the Prisma client.
 *
 * Use the TCP adapter for local Postgres and pooled Neon on Node.
 */
export const createPrismaClient = (env: DatabaseConfig) =>
  new PrismaClient({
    adapter: new PrismaPg(env.DATABASE_URL),
  });

export type Database = ReturnType<typeof createPrismaClient>;

export * from "./rate-limit";
