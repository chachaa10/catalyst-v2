import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import svelte from "ultracite/oxlint/svelte";

export default defineConfig({
  extends: [core, svelte],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    "apps/web/src/lib/components/ui/**/*.svelte",
  ],
  jsPlugins: [{ name: "catalyst", specifier: "./oxlint/plugins/no-try.js" }],
  overrides: [
    {
      files: [
        "apps/web/src/**/*.server.ts",
        "apps/web/src/**/+server.ts",
        "apps/web/src/context.ts",
        "apps/web/src/services.ts",
        "apps/web/src/lib/server/**/*.ts",
        "packages/auth/src/**/*.ts",
        "packages/core/src/**/*.ts",
        "packages/db/src/**/*.ts",
        "packages/db/prisma/**/*.ts",
      ],
      rules: { "catalyst/no-try": "error" },
    },
    {
      // A benchmark measures one request at a time, so an await in a loop is the
      // point. These rules would force the harness to run requests in parallel.
      files: ["performance-benchmarks/**/*.ts"],
      rules: {
        "no-await-expression-member": "off",
        "no-await-in-loop": "off",
        "prefer-destructuring": "off",
        "require-await": "off",
      },
    },
  ],
});
