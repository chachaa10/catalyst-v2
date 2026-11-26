import { defineConfig } from "@playwright/test";

import {
  baseURL,
  e2eDatabaseUrl,
  e2ePort,
  guardE2eDatabase,
  storageStatePath,
  varlockKey,
} from "./apps/web/test/e2e/env";

// The guard runs before the build, so a wrong database name stops the run.
const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());

export default defineConfig({
  expect: { timeout: 10_000 },
  fullyParallel: false,
  globalSetup: "./apps/web/test/e2e/global-setup.ts",
  // Every test is bounded. A journey that needs longer is a broken journey.
  timeout: 30_000,
  testMatch: "**/*.e2e.{ts,js}",
  use: {
    baseURL,
    storageState: storageStatePath,
    trace: "off",
  },
  webServer: {
    // The preview command owns the port, so a checkout can run its own server.
    command: `bun run build && bun run preview --port ${e2ePort} --strictPort`,
    cwd: "apps/web",
    env: {
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      NODE_ENV: "production",
      _VARLOCK_ENV_KEY: varlockKey,
    },
    // The port check waits for the server. The database is created afterwards.
    port: e2ePort,
    reuseExistingServer: false,
    timeout: 300_000,
  },
  workers: 1,
});
