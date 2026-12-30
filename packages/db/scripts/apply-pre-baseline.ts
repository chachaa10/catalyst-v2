import { readFileSync } from "node:fs";
import path from "node:path";

import pg from "pg";

const sqlFile = path.join(
  import.meta.dirname,
  "..",
  "prisma",
  "pre-baseline.sql"
);

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to prepare the database.");
}

const client = new pg.Client({ connectionString });

await client.connect();

try {
  await client.query(readFileSync(sqlFile, "utf-8"));
} finally {
  await client.end();
}
