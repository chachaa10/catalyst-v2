import path from "node:path";

import { LOCAL_DATABASE_URL } from "@catalyst-v2/db";
import { inject } from "vite-plus/test";

import { loadEnvFile } from "../load-env";

declare module "vitest" {
  interface ProvidedContext {
    testDatabaseUrls: string[];
  }
}

export const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

loadEnvFile(path.join(repositoryRoot, "apps/web/.env.local"));

loadEnvFile(path.join(repositoryRoot, ".env"));

export const testDatabasePrefix = "catalyst_test_";

const databaseNameOf = (url: string) =>
  decodeURIComponent(new URL(url).pathname.replace(/^\//u, ""));

export const databaseUrl = () =>
  process.env["TEST_DATABASE_URL"] ?? LOCAL_DATABASE_URL;

export const urlForDatabase = (base: string, name: string) => {
  const url = new URL(base);
  url.pathname = `/${name}`;

  return url.toString();
};

export const guardTestDatabase = (url: string) => {
  const name = databaseNameOf(url);

  if (!name.startsWith(testDatabasePrefix)) {
    throw new Error(
      `Refuse to run: "${name}" is not a test database. Use ${testDatabasePrefix}<key>.`
    );
  }

  if (name === databaseNameOf(LOCAL_DATABASE_URL)) {
    throw new Error(
      "Refuse to run: the test database is the development database."
    );
  }

  return url;
};

export const testDatabaseUrl = () => {
  const worker = Number(process.env["VITEST_POOL_ID"]);
  const url = inject("testDatabaseUrls")?.[worker - 1];

  if (url === undefined) {
    throw new Error(
      "No database for this Vitest worker. Use an integration test file."
    );
  }

  return guardTestDatabase(url);
};
