import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["packages/core/test/harness/global-setup.ts"],
    include: ["packages/core/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
    pool: "forks",
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
