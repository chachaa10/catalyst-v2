import path from "node:path";

import { defineConfig as definePostgresConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";
import "varlock/auto-load";

const nonEmpty = (value: string | undefined) =>
  value === undefined || value === "" ? null : value;

const databaseUrl =
  nonEmpty(process.env.DATABASE_URL_UNPOOLED) ??
  nonEmpty(process.env.DATABASE_URL) ??
  undefined;

export default definePrismaConfig({
  orm: definePostgresConfig({
    contract: "prisma/contract.prisma",
    output: "prisma/generated8",
    db: {
      connection: databaseUrl,
    },
    migrations: {
      dir: path.join("prisma", "migrations8"),
    },
  }),
});
