import path from "node:path";

import { defineConfig, env } from "prisma/config";
import "varlock/auto-load";

// A schema migration prefers the direct connection, because a pooled
// connection can fail on session state and prepared statements. Development
// falls back to the local Docker Postgres from `docker-compose.yml`.
const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  env("DATABASE_URL");

export default defineConfig({
  datasource: {
    url: databaseUrl,
  },
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "bun run db:seed",
  },
  schema: path.join("prisma", "schema"),
});
