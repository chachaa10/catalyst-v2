import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** The repository root, three levels above this file. */
export const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/** Load one environment file without overwriting a set value. */
const loadEnvFile = (file: string): void => {
  if (!existsSync(file)) {
    return;
  }
  for (const line of readFileSync(file, "utf-8").split("\n")) {
    const match = /^(?<key>[A-Z_]+)=(?<value>.*)$/u.exec(line.trim());
    const key = match?.groups?.["key"];
    const value = match?.groups?.["value"];
    if (!(key && value !== undefined) || process.env[key] !== undefined) {
      continue;
    }
    process.env[key] = value.replaceAll(/^["']|["']$/gu, "");
  }
};

loadEnvFile(path.resolve(repositoryRoot, "apps/web/.env.local"));
loadEnvFile(path.resolve(repositoryRoot, ".env"));

/**
 * The database that holds the test tables. The suite never touches the
 * development database. Each checkout holds its own database, so two worktrees
 * can run the suite at the same time without one run seeing the rows of the
 * other.
 */
const checkoutKey = createHash("sha1").update(repositoryRoot).digest("hex");

export const testDatabaseName =
  process.env["TEST_DATABASE_NAME"] ??
  `catalyst_test_${checkoutKey.slice(0, 8)}`;

export const databaseUrl = (): string => {
  const raw =
    process.env["TEST_DATABASE_URL"] ??
    process.env["DATABASE_URL_UNPOOLED"] ??
    process.env["DATABASE_URL"];
  if (!raw) {
    throw new Error(
      "Set DATABASE_URL in apps/web/.env.local or TEST_DATABASE_URL."
    );
  }
  return raw;
};

/**
 * The connection string for the test database.
 * The Neon adapter ignores the `schema` URL parameter, so the suite uses a
 * separate database. A worktree can then run the suite beside another one.
 */
export const testDatabaseUrl = (): string => {
  const url = new URL(databaseUrl());
  url.pathname = `/${testDatabaseName}`;
  return url.toString();
};
