import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

import { normalizeSslMode } from "@catalyst-v2/db/connection-string";

const root = path.join(import.meta.dirname, "..");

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

const fail = (command: string, message: string): never => {
  console.error(`${command}: ${message}`);
  process.exit(1);
};

const hostOf = (value: string | undefined) => {
  if (value === undefined || value.length === 0 || !URL.canParse(value)) {
    return null;
  }

  return new URL(value).hostname;
};

const readEnvFile = (file: string) => {
  if (!existsSync(file)) {
    return {};
  }

  return parseEnv(readFileSync(file, "utf-8"));
};

const readDevHosts = () => {
  const hosts = new Set<string>();

  for (const file of devEnvPaths) {
    const values = readEnvFile(file);

    for (const key of envKeys) {
      const host = hostOf(values[key]);

      if (host !== null && host.length > 0) {
        hosts.add(host);
      }
    }
  }

  return hosts;
};

const loadProdEnvFile = () => {
  for (const [key, value] of Object.entries(readEnvFile(prodEnvPath))) {
    if (value !== undefined && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
};

export const resolveProdDatabaseUrl = (
  command: string,
  keys: readonly DatabaseEnvKey[]
) => {
  const exported = keys.some((key) => process.env[key] !== undefined);

  if (!exported) {
    loadProdEnvFile();
  }

  const devHosts = readDevHosts();

  const candidates = keys
    .values()
    .map((key) => process.env[key])
    .filter((value): value is string => Boolean(value))
    .toArray();

  const missingUrl = `Set DATABASE_URL or DATABASE_URL_UNPOOLED in the environment, or add ${path.basename(prodEnvPath)} to the repository root.`;

  if (candidates.length === 0) {
    return fail(command, missingUrl);
  }

  const target =
    candidates.find((value) => {
      const host = hostOf(value);

      return host !== null && !devHosts.has(host);
    }) ?? candidates.at(0);

  if (target === undefined || target.length === 0) {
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

  return { host, url: normalizeSslMode(target) };
};
