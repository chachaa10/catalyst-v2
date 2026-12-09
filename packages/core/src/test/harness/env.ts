import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { LOCAL_DATABASE_URL } from "@catalyst-v2/db";
import { inject } from "vitest";

declare module "vitest" {
  interface ProvidedContext {
    testDatabaseUrls: string[];
  }
}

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
    const key = match?.groups?.["key"];
    const value = match?.groups?.["value"];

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

export const databaseUrl = () =>
  process.env["TEST_DATABASE_URL"] ?? LOCAL_DATABASE_URL;

export const testDatabaseUrl = () => {
  const worker = Number(process.env["VITEST_POOL_ID"]);
  const url = inject("testDatabaseUrls")?.[worker - 1];

  if (url === undefined) {
    throw new Error(
      "No database for this Vitest worker. Use an integration test file."
    );
  }

  return url;
};
