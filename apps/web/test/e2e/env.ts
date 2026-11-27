/**
 * The e2e seam reads one database and no other. The name is derived from the
 * checkout path, so two worktrees can run the suite at the same time.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** The repository root, four levels above this file. */
export const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

export const appRoot = path.join(repositoryRoot, "apps/web");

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

loadEnvFile(path.join(appRoot, ".env.local"));
loadEnvFile(path.join(repositoryRoot, ".env"));

/**
 * The preview port. Another checkout can hold 4173, so a run may pick its own
 * port with `E2E_PORT`. The default stays the documented 4173.
 */
export const previewPort = Number(process.env["E2E_PORT"] ?? 4173);

/** The preview server. `localhost` is a trusted origin, so the cookie sticks. */
export const baseURL = `http://localhost:${previewPort}`;

/** Every e2e database name starts here. The guard below trusts only this prefix. */
export const e2eDatabasePrefix = "catalyst_e2e_";

const checkoutKey = createHash("sha1").update(repositoryRoot).digest("hex");

export const e2eDatabaseName =
  process.env["E2E_DATABASE_NAME"] ??
  `${e2eDatabasePrefix}${checkoutKey.slice(0, 8)}`;

/** The server the migrations and the seed connect to before the database exists. */
export const baseDatabaseUrl = (): string => {
  const raw =
    process.env["E2E_DATABASE_URL"] ??
    process.env["DATABASE_URL_UNPOOLED"] ??
    process.env["DATABASE_URL"];
  if (!raw) {
    throw new Error("Set DATABASE_URL in apps/web/.env.local.");
  }
  return raw;
};

export const databaseNameOf = (url: string): string =>
  decodeURIComponent(new URL(url).pathname.replace(/^\//u, ""));

export const e2eDatabaseUrl = (): string => {
  const url = new URL(baseDatabaseUrl());
  url.pathname = `/${e2eDatabaseName}`;
  return url.toString();
};

/** The name the repository env file points at. That database is off limits. */
const developmentDatabaseName = (): string | null => {
  const file = path.join(appRoot, ".env.local");
  if (!existsSync(file)) {
    return null;
  }
  for (const line of readFileSync(file, "utf-8").split("\n")) {
    const match = /^DATABASE_URL="?(?<value>[^"]+)"?$/u.exec(line.trim());
    const value = match?.groups?.["value"];
    if (value) {
      return databaseNameOf(value);
    }
  }
  return null;
};

/**
 * Refuse to run against any database but the e2e one. The development database
 * holds the team records, so a mistyped name must stop the run.
 */
export const guardE2eDatabase = (url: string = e2eDatabaseUrl()): string => {
  const name = databaseNameOf(url);
  if (!name.startsWith(e2eDatabasePrefix)) {
    throw new Error(
      `Refuse to run: "${name}" is not an e2e database. Use ${e2eDatabasePrefix}<key>.`
    );
  }
  if (name === developmentDatabaseName()) {
    throw new Error(
      "Refuse to run: the e2e database is the development database."
    );
  }
  return url;
};

/** The run artifacts sit in the git ignored Playwright output folder. */
export const artifactsDir = path.join(repositoryRoot, "test-results", "e2e");

export const storageStatePath = path.join(artifactsDir, "storage-state.json");

export const fixturesPath = path.join(artifactsDir, "fixtures.json");

/** The admin the suite signs in with. The seed writes this account. */
export const adminCredentials = {
  email: "e2e.admin@lcc.edu.ph",
  password: "Qwert1234",
} as const;

/**
 * A production build encrypts the resolved env with this key. The key protects
 * the local build output only, and the output folder is git ignored.
 */
export const varlockKey =
  process.env["E2E_VARLOCK_KEY"] ??
  "00000000000000000000000000000000000000000000000000000000e2e0c0de";
