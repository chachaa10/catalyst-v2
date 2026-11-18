import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // One database per checkout. Run the files one at a time, so a file never
    // sees the rows of another file before its rollback.
    fileParallelism: false,
    globalSetup: ["packages/core/test/harness/global-setup.ts"],
    include: ["packages/core/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
    pool: "forks",
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
