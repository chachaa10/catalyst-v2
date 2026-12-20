import { strict as effectStrict } from "@effect/tsgo/oxlint-presets";
import ultraciteFmt from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import landmines from "ultracite/oxlint/landmines";
import playwright from "ultracite/oxlint/playwright";
import shadcn from "ultracite/oxlint/shadcn";
import svelte from "ultracite/oxlint/svelte";
import vitest from "ultracite/oxlint/vitest";
import { defineConfig } from "vite-plus";

export default defineConfig({
  defaultPackage: "./apps/web",
  lint: {
    env: core.env,
    extends: [
      core,
      svelte,
      vitest,
      playwright,
      effectStrict,
      shadcn,
      landmines,
      antiSlop,
    ],
    ignorePatterns: [
      ...(core.ignorePatterns ?? []),
      "apps/web/src/lib/components/ui/**",
      ".agents/**",
    ],
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "catalyst", specifier: "./oxlint/plugins/no-try.js" },
      {
        name: "catalyst-architecture",
        specifier: "./oxlint/plugins/architecture.js",
      },
      {
        name: "catalyst-test-naming",
        specifier: "./oxlint/plugins/test-naming.js",
      },
      {
        name: "catalyst-colors",
        specifier: "./oxlint/plugins/no-hardcoded-colors.js",
      },
      ...shadcn.jsPlugins,
      ...landmines.jsPlugins,
      { name: "complexity", specifier: "oxlint-plugin-complexity" },
    ],
    options: { typeAware: true, typeCheck: false },
    plugins: ["typescript"],
    rules: {
      "no-unused-vars": [
        "error",
        {
          args: "all",
          argsIgnorePattern: "^$",
          caughtErrors: "all",
          caughtErrorsIgnorePattern: "^$",
          destructuredArrayIgnorePattern: "^$",
          ignoreRestSiblings: false,
          ignoreUsingDeclarations: false,
          varsIgnorePattern: "^$",
        },
      ],
      "catalyst/no-comments": "error",
      "catalyst-architecture/application-no-persistence": "error",
      "catalyst-architecture/exhaustive-error-mapping": "error",
      "catalyst-architecture/persistence-public-imports": "error",
      "catalyst-test-naming/test-file-naming": "error",
      "landmines-style/no-comments": "off",
      "typescript/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "typescript/no-non-null-assertion": "error",
      "typescript/no-explicit-any": "error",
      "typescript/ban-ts-comment": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/no-unsafe-argument": "error",
      "effecttsgo/global-console-in-effect": "error",
      "effecttsgo/global-date-in-effect": "error",
      "complexity/complexity": ["error", { cognitive: 15 }],
      "anti-slop/require-safety-comment-for-type-assertion": "off",
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    overrides: [
      {
        files: ["oxlint/plugins/**"],
        rules: {
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-return": "off",
          "typescript/no-unsafe-argument": "off",
          "typescript/strict-boolean-expressions": "off",
        },
      },
      {
        files: [
          "apps/web/src/**/*.ts",
          "packages/auth/src/**/*.ts",
          "packages/core/src/layers.ts",
          "packages/core/src/modules/academics/**/*.ts",
          "packages/core/src/modules/applications/**/*.ts",
          "packages/core/src/modules/audit/**/*.ts",
          "packages/core/src/modules/notifications/**/*.ts",
          "packages/core/src/modules/ojt-records/**/*.ts",
          "packages/core/src/modules/organizations/**/*.ts",
          "packages/core/src/modules/placements/**/*.ts",
          "packages/core/src/modules/requirements/**/*.ts",
          "packages/core/src/shared/**/*.ts",
        ],
        rules: {
          "catalyst-architecture/transaction-service-only": "error",
        },
      },
      {
        files: ["**/generated/**"],
        rules: {
          "typescript/consistent-type-assertions": "off",
          "typescript/no-explicit-any": "off",
        },
      },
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
        files: ["**/generated/**", "**/env.ts"],
        rules: {
          "catalyst/no-comments": "off",
        },
      },
      {
        files: ["apps/web/src/**", "packages/*/src/**"],
        rules: {
          "import/no-relative-parent-imports": "error",
        },
      },
      {
        files: ["apps/web/src/**/*.svelte", "apps/web/src/**/*.ts"],
        rules: {
          "catalyst-colors/no-hardcoded-colors": "error",
        },
      },
      {
        files: ["apps/web/test/e2e/**/*.e2e.spec.ts"],
        plugins: ["vitest"],
        rules: {
          "vitest/consistent-test-filename": "off",
          "landmines-structure/test-file-names": "off",
        },
      },
    ],
  },
  fmt: {
    ...ultraciteFmt,
    ignorePatterns: [
      ...(ultraciteFmt.ignorePatterns ?? []),
      "docs/**",
      "**/*.md",
      ".agents/**",
    ],
  },
  staged: {
    "*.{js,ts,jsx,tsx,svelte,json,jsonc,css}": "effect-tsgo vp check --fix",
  },
});
