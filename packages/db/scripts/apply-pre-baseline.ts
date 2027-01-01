import { readFileSync } from "node:fs";
import path from "node:path";

import { Client } from "pg";

const sqlFile = path.join(
  import.meta.dirname,
  "..",
  "prisma",
  "pre-baseline.sql"
);

const { DATABASE_URL, DATABASE_URL_UNPOOLED } = process.env;

const connectionString = DATABASE_URL_UNPOOLED ?? DATABASE_URL;

if (connectionString === undefined || connectionString === "") {
  throw new Error("DATABASE_URL is required to prepare the database.");
}

const client = new Client({ connectionString });

await client.connect();

try {
  await client.query(readFileSync(sqlFile, "utf-8"));
} finally {
  await client.end();
}
