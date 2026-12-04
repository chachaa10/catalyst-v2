import path from "node:path";

import { defineConfig, env } from "prisma/config";
import "varlock/auto-load";

const nonEmpty = (value: string | undefined) =>
  value === undefined || value === "" ? null : value;

const databaseUrl =
  nonEmpty(process.env.DATABASE_URL_UNPOOLED) ??
  nonEmpty(process.env.DATABASE_URL) ??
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
