import { defineConfig } from "@playwright/test";

import {
  baseURL,
  e2eDatabaseUrl,
  e2ePort,
  guardE2eDatabase,
  storageStatePath,
  varlockKey,
} from "./apps/web/test/e2e/env";
import { storageEndpoint } from "./apps/web/test/e2e/storage-stub";

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

export default defineConfig({
  expect: { timeout: 10_000 },
  fullyParallel: false,
  globalSetup: "./apps/web/test/e2e/global-setup.ts",

  timeout: 30_000,
  testDir: "./apps/web/test/e2e",
  testMatch: "**/*.e2e.{ts,js}",
  use: {
    baseURL,
    storageState: storageStatePath,
    trace: "off",
  },
  webServer: {
    command: `bun scripts/run-vite.ts build && bun run preview -- --port ${e2ePort}`,
    cwd: "apps/web",
    env: {
      AWS_ACCESS_KEY_ID: "e2e-storage-key",
      AWS_ENDPOINT_URL_S3: storageEndpoint,
      AWS_REGION: "us-east-1",
      AWS_SECRET_ACCESS_KEY: "e2e-storage-secret",
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      NODE_ENV: "production",
      _VARLOCK_ENV_KEY: varlockKey,
    },

    port: e2ePort,
    reuseExistingServer: false,
    timeout: 300_000,
  },
  workers: 1,
});
