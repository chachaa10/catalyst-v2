import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { LOCAL_DATABASE_URL } from "@catalyst-v2/db";

export const repositoryRoot = path.resolve(
  import.meta.dirname,
  "../../../../.."
);

const loadEnvFile = (file: string) => {
  if (!existsSync(file)) {
    return;
  }

  for (const line of readFileSync(file, "utf-8").split("\n")) {
    const match = /^(?<key>[A-Z_]+)=(?<value>.*)$/u.exec(line.trim());
    const key = match?.groups?.key;
    const value = match?.groups?.value;

    if (
      key === undefined ||
      value === undefined ||
      process.env[key] !== undefined
    ) {
      continue;
    }

    process.env[key] = value.replaceAll(/^["']|["']$/gu, "");
  }
};

loadEnvFile(path.resolve(repositoryRoot, "apps/web/.env.local"));

loadEnvFile(path.resolve(repositoryRoot, ".env"));

const checkoutKey = createHash("sha1").update(repositoryRoot).digest("hex");

export const testDatabaseName =
  process.env.TEST_DATABASE_NAME ?? `catalyst_test_${checkoutKey.slice(0, 8)}`;

export const databaseUrl = () =>
  process.env.TEST_DATABASE_URL ?? LOCAL_DATABASE_URL;

export const testDatabaseUrl = () => {
  const url = new URL(databaseUrl());
  url.pathname = `/${testDatabaseName}`;

  return url.toString();
};
