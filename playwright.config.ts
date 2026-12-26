import { defineConfig } from "@playwright/test";

import {
  baseURL,
  e2eDatabaseUrl,
  e2ePort,
  guardE2eDatabase,
} from "./apps/web/test/e2e/env.js";

const databaseUrl = guardE2eDatabase(e2eDatabaseUrl());
const credentialTest = /@admin-credential/u;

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
    trace: "retain-on-failure",
  },
  projects: [
    { name: "app", grepInvert: credentialTest, teardown: "admin-credential" },
    { name: "admin-credential", grep: credentialTest, workers: 1 },
  ],
  webServer: {
    command: `mkdir -p ../../.pi/logs && bunx vp dev --config vite.e2e.config.ts --port ${e2ePort} --strictPort --bypass-lock > ../../.pi/logs/e2e-dev-server.log 2>&1`,
    cwd: "apps/web",
    env: {
      BETTER_AUTH_URL: baseURL,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
    },

    port: e2ePort,
    reuseExistingServer: false,
    timeout: 300_000,
  },
  workers: 1,
});
