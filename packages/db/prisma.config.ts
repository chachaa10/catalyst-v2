import path from "node:path";

import { defineConfig, env } from "prisma/config";
import "varlock/auto-load";

// Neon recommends a direct connection for schema migrations. Pooled
// connections can fail on session state and prepared statements.
const databaseUrl = process.env.DATABASE_URL_UNPOOLED || env("DATABASE_URL");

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
