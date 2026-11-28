import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const root = path.join(import.meta.dirname, "..");

// The production URL comes from the repository root file that the Neon CLI
// writes. The development URLs identify the hosts that a production command
// must refuse.
const prodEnvPath = path.join(root, ".env.neon.production.local");
const devEnvPaths = [
  path.join(root, "packages", "db", ".env.local"),
  path.join(root, "apps", "web", ".env.local"),
];

type DatabaseEnvKey = "DATABASE_URL" | "DATABASE_URL_UNPOOLED";

const envKeys: readonly DatabaseEnvKey[] = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
];

const localHosts = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

export interface ProductionDatabase {
  host: string;
  url: string;
}

/**
 * Stop the command with a clear message.
 */
const fail = (command: string, message: string): never => {
  console.error(`${command}: ${message}`);
  process.exit(1);
};

/**
 * Return the host name of a database URL.
 */
const hostOf = (value: string | undefined): string | null => {
  if (!value || !URL.canParse(value)) {
    return null;
  }

  return new URL(value).hostname;
};

/**
 * Return the values from an env file. A missing file has no values.
 */
const readEnvFile = (file: string): Record<string, string | undefined> => {
  if (!existsSync(file)) {
    return {};
  }

  return parseEnv(readFileSync(file, "utf-8"));
};

/**
 * Return the database hosts from the local env files.
 */
const readDevHosts = (): Set<string> => {
  const hosts = new Set<string>();

  for (const file of devEnvPaths) {
    const values = readEnvFile(file);
    for (const key of envKeys) {
      const host = hostOf(values[key]);
      if (host) {
        hosts.add(host);
      }
    }
  }

  return hosts;
};

/**
 * Copy the values from the prod env file into the environment.
 *
 * The caller runs this only when the command exports no target key, so a
 * value from the file can never replace the target that the caller chose.
 */
const loadProdEnvFile = (): void => {
  for (const [key, value] of Object.entries(readEnvFile(prodEnvPath))) {
    if (value !== undefined && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
};

/**
 * Return the production database URL, or stop the command.
 *
 * The command reads `DATABASE_URL` or `DATABASE_URL_UNPOOLED` from the
 * environment. When neither variable exists, it reads the repository root
 * `.env.neon.production.local`. The `keys` order picks the preferred URL. The
 * command refuses a development or local host, so a wrong env file cannot
 * damage a development database.
 */
export const resolveProdDatabaseUrl = (
  command: string,
  keys: readonly DatabaseEnvKey[]
): ProductionDatabase => {
  // The env file is a fallback, not a merge. When the caller exports any key,
  // those values are the whole candidate set. A merge would let a production
  // URL from the file win over an exported local URL, and the guards below
  // would then pass a target that the caller never asked for.
  const exported = keys.some((key) => process.env[key] !== undefined);

  if (!exported) {
    loadProdEnvFile();
  }

  const devHosts = readDevHosts();

  const candidates = keys
    .map((key) => process.env[key])
    .filter((value): value is string => Boolean(value));
  const missingUrl = `Set DATABASE_URL or DATABASE_URL_UNPOOLED in the environment, or add ${path.basename(prodEnvPath)} to the repository root.`;

  if (candidates.length === 0) {
    return fail(command, missingUrl);
  }

  // Prefer a URL that is not a development host when both variables exist.
  const target =
    candidates.find((value) => {
      const host = hostOf(value);
      return host !== null && !devHosts.has(host);
    }) ?? candidates.at(0);

  if (!target) {
    return fail(command, missingUrl);
  }

  if (!URL.canParse(target)) {
    return fail(command, "The database URL is not valid.");
  }

  const targetUrl = new URL(target);
  const { hostname: host, protocol } = targetUrl;

  if (devHosts.has(host)) {
    return fail(
      command,
      `Refusing to run against the development host ${host}.`
    );
  }

  if (localHosts.has(host) || host.endsWith(".local")) {
    return fail(command, `Refusing to run against ${host}.`);
  }

  if (protocol !== "postgres:" && protocol !== "postgresql:") {
    return fail(command, "The database URL must use the postgres scheme.");
  }

  return { host, url: target };
};
