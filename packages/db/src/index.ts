import { PrismaClient } from "@catalyst-v2/db/generated";
import { PrismaPg } from "@prisma/adapter-pg";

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

export const createPrismaClient = (env: DatabaseConfig) =>
  new PrismaClient({
    adapter: new PrismaPg(normalizeSslMode(env.DATABASE_URL)),
  });

export type Database = ReturnType<typeof createPrismaClient>;

export * from "./full-name";

export * from "./rate-limit";
