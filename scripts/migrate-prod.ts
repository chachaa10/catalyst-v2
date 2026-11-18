import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const root = path.join(import.meta.dirname, "..");
const dbDir = path.join(root, "packages", "db");
const localEnvPath = path.join(dbDir, ".env.local");
const webEnvPath = path.join(root, "apps", "web", ".env.local");
const prodEnvPath = path.join(root, ".env.neon.production.local");
const localHosts = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

/**
 * Stop the script with a clear message.
 */
const fail = (message: string): never => {
  console.error(`db:migrate:prod: ${message}`);
  process.exit(1);
};

/**
 * Return the host name of a database URL.
 */
const hostOf = (value: string | undefined): string | null => {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
};

/**
 * Return the development hosts from the local env file.
 */
const readDevHosts = (): Set<string> => {
  const hosts = new Set<string>();
  for (const file of [localEnvPath, webEnvPath]) {
    if (!existsSync(file)) {
      continue;
    }

    const values = parseEnv(readFileSync(file, "utf-8"));
    for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
      const host = hostOf(values[key]);
      if (host) {
        hosts.add(host);
      }
    }
  }

  return hosts;
};

/**
 * Return a database URL or stop the script.
 */
const requireTarget = (value: string | undefined): string => {
  if (!value) {
    return fail(
      "Set DATABASE_URL or DATABASE_URL_UNPOOLED in the environment, or add .env.neon.production.local to the repository root."
    );
  }

  return value;
};

/**
 * Parse a database URL or stop the script.
 */
const parseUrl = (value: string): URL => {
  try {
    return new URL(value);
  } catch {
    return fail("The database URL is not valid.");
  }
};

const loadEnvFile = (file: string): void => {
  if (!existsSync(file)) {
    return;
  }

  const values = parseEnv(readFileSync(file, "utf-8"));
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
};

const devHosts = readDevHosts();
loadEnvFile(prodEnvPath);
const candidates = [
  process.env.DATABASE_URL_UNPOOLED,
  process.env.DATABASE_URL,
].filter((value): value is string => Boolean(value));

// Prefer the unpooled URL. Skip a development host when an exported
// production URL is also present.
const target = requireTarget(
  candidates.find((value) => {
    const candidateHost = hostOf(value);
    return candidateHost !== null && !devHosts.has(candidateHost);
  }) ?? candidates.at(0)
);
const targetUrl = parseUrl(target);
const { hostname: host } = targetUrl;
const { protocol } = targetUrl;

if (devHosts.has(host)) {
  fail(
    `Refusing to run production migrations against the development host ${host}.`
  );
}

if (localHosts.has(host) || host.endsWith(".local")) {
  fail(`Refusing to run production migrations against ${host}.`);
}

if (protocol !== "postgres:" && protocol !== "postgresql:") {
  fail("The database URL must use the postgres scheme.");
}

console.log(`Applying migrations to ${host}.`);

const result = spawnSync("bunx", ["prisma", "migrate", "deploy"], {
  cwd: dbDir,
  env: { ...process.env, DATABASE_URL: target, DATABASE_URL_UNPOOLED: target },
  shell: process.platform === "win32",
  stdio: "inherit",
});

process.exit(result.status ?? 1);
