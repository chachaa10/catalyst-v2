import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

const aliases = {
  "@": fileURLToPath(new URL("apps/web/src", import.meta.url)),
  "@auth": fileURLToPath(new URL("packages/auth/src", import.meta.url)),
  "@core": fileURLToPath(new URL("packages/core/src", import.meta.url)),
  "@db": fileURLToPath(new URL("packages/db/src", import.meta.url)),
};

const roots = [
  "apps/web/src",
  "apps/web/test",
  "packages/auth/src",
  "packages/core/src",
  "packages/core/test",
  "packages/db/src",
];

const tests = roots.map((root) => `${root}/**/*.test.ts`);

const integrationTests = roots.map(
  (root) => `${root}/**/*.integration.test.ts`
);

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    environment: "node",
    maxWorkers: Math.min(4, availableParallelism()),
    projects: [
      {
        test: {
          exclude: [...configDefaults.exclude, ...integrationTests],
          include: tests,
          isolate: false,
          name: "unit",
          pool: "threads",
        },
      },
      {
        test: {
          globalSetup: ["packages/core/src/test/harness/global-setup.ts"],
          include: integrationTests,
          name: "integration",
        },
      },
    ],
  },
});
