import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const aliases = {
  "@": fileURLToPath(new URL("apps/web/src", import.meta.url)),
  "@auth": fileURLToPath(new URL("packages/auth/src", import.meta.url)),
  "@core": fileURLToPath(new URL("packages/core/src", import.meta.url)),
  "@db": fileURLToPath(new URL("packages/db/src", import.meta.url)),
};

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    environment: "node",

    fileParallelism: false,
    globalSetup: ["packages/core/src/test/harness/global-setup.ts"],
    include: [
      "apps/web/src/**/*.test.ts",
      "apps/web/test/**/*.test.ts",
      "packages/core/src/**/*.test.ts",
      "packages/core/test/**/*.test.ts",
      "packages/db/src/**/*.test.ts",
    ],
    pool: "forks",
  },
});
