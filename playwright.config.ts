import { defineConfig } from "@playwright/test";

import {
  baseURL,
  e2eDatabaseUrl,
  e2ePort,
  guardE2eDatabase,
} from "./apps/web/test/e2e/env.js";
import { storageEndpoint } from "./apps/web/test/e2e/storage-stub.js";

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

export default defineConfig({
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 1,
  globalSetup: "./apps/web/test/e2e/global-setup.ts",

  timeout: 60_000,
  testDir: "./apps/web/test/e2e",
  testMatch: "**/*.e2e.spec.{ts,js}",
  use: {
    baseURL,
    trace: "off",
  },
  webServer: {
    command: `bunx vp dev --config vite.e2e.config.ts --port ${e2ePort} --strictPort --bypass-lock`,
    cwd: "apps/web",
    env: {
      AWS_ACCESS_KEY_ID: "e2e-storage-key",
      AWS_ENDPOINT_URL_S3: storageEndpoint,
      AWS_REGION: "us-east-1",
      AWS_SECRET_ACCESS_KEY: "e2e-storage-secret",
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
    },

    port: e2ePort,
    reuseExistingServer: process.env["CI"] !== "true",
    timeout: 300_000,
  },
  workers: 1,
});
