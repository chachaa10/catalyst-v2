import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { svelte, vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { configDefaults, defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

const cloudflareWorkersMock = fileURLToPath(
  new URL(
    "apps/web/test/component/mocks/cloudflare-workers.ts",
    import.meta.url
  )
);

const aliases = {
  "cloudflare:workers": cloudflareWorkersMock,
  "@": fileURLToPath(new URL("apps/web/src", import.meta.url)),
  "@auth": fileURLToPath(new URL("packages/auth/src", import.meta.url)),
  "@core": fileURLToPath(new URL("packages/core/src", import.meta.url)),
  "@db": fileURLToPath(new URL("packages/db/src", import.meta.url)),
  "@test": fileURLToPath(new URL("apps/web/test", import.meta.url)),
};

const resolve = { alias: aliases };

const componentResolve = {
  alias: [
    ...Object.entries(aliases).map(([find, replacement]) => ({
      find,
      replacement,
    })),
    {
      find: /^cloudflare:workers$/u,
      replacement: cloudflareWorkersMock,
    },
    {
      find: /^\$app\/forms$/u,
      replacement: fileURLToPath(
        new URL("apps/web/test/component/mocks/app-forms.ts", import.meta.url)
      ),
    },
    {
      find: /^\$app\/state$/u,
      replacement: fileURLToPath(
        new URL("apps/web/test/component/mocks/app-state.ts", import.meta.url)
      ),
    },
    {
      find: /^\$app\/paths$/u,
      replacement: fileURLToPath(
        new URL("apps/web/test/component/mocks/app-paths.ts", import.meta.url)
      ),
    },
    {
      find: /^\$app\/navigation$/u,
      replacement: fileURLToPath(
        new URL(
          "apps/web/test/component/mocks/app-navigation.ts",
          import.meta.url
        )
      ),
    },
  ],
};

const wasmModulePlugin: Plugin = {
  enforce: "pre",
  load(id) {
    if (!id.startsWith("\0wasm-module:")) {
      return null;
    }

    const file = id.slice("\0wasm-module:".length);

    return `import { readFileSync } from "node:fs";\nexport default new WebAssembly.Module(readFileSync(${JSON.stringify(file)}));`;
  },
  name: "vitest-wasm-module-query",
  resolveId(source, importer) {
    if (!source.endsWith(".wasm?module")) {
      return null;
    }

    const file = path.resolve(
      path.dirname(importer ?? ""),
      source.slice(0, -"?module".length)
    );

    return `\0wasm-module:${file}`;
  },
};

const roots = [
  "apps/web/src",
  "apps/web/test",
  "oxlint",
  "packages/auth/src",
  "packages/core/src",
  "packages/core/test",
  "packages/db/src",
];

const tests = roots.map((root) => `${root}/**/*.test.ts`);

const integrationTests = roots.map(
  (root) => `${root}/**/*.integration.test.ts`
);

const componentTests = roots.map((root) => `${root}/**/*.component.test.ts`);

const mockedIntegrationTests = [
  "apps/web/src/lib/correction-email.integration.test.ts",
  "apps/web/src/lib/server/student/account/test/profile-action-failure.integration.test.ts",
  "apps/web/src/lib/server/test/correction-routing.integration.test.ts",
  "apps/web/src/lib/server/test/email-worker.integration.test.ts",
  "apps/web/src/lib/server/test/student-onboarding.integration.test.ts",
  "apps/web/src/lib/server/test/terms-acceptance.integration.test.ts",
  "apps/web/src/routes/(admin)/admin/terms/[id]/term-state.integration.test.ts",
  "apps/web/src/routes/(auth)/sign-up/company-representative/test/employer-signup-duplicate-email.integration.test.ts",
  "apps/web/test/integration/activation-onboarding.integration.test.ts",
  "apps/web/test/integration/auth-email-quota-pause.integration.test.ts",
  "apps/web/test/integration/identity-access-boundaries.integration.test.ts",
];

export default defineConfig({
  resolve,
  test: {
    environment: "node",
    globals: true,
    maxWorkers: Math.min(4, availableParallelism()),
    projects: [
      {
        plugins: [wasmModulePlugin],
        test: {
          exclude: [
            ...configDefaults.exclude,
            ...integrationTests,
            ...componentTests,
          ],
          include: tests,
          isolate: true,
          name: "unit",
          pool: "threads",
        },
      },
      {
        plugins: [wasmModulePlugin],
        test: {
          globalSetup: ["apps/web/test/integration/global-setup.ts"],
          exclude: mockedIntegrationTests,
          include: integrationTests,
          isolate: false,
          name: "integration",
          setupFiles: ["apps/web/test/integration/setup.ts"],
        },
      },
      {
        plugins: [wasmModulePlugin],
        test: {
          globalSetup: ["apps/web/test/integration/global-setup.ts"],
          include: mockedIntegrationTests,
          name: "integration-mocked",
          setupFiles: ["apps/web/test/integration/setup.ts"],
        },
      },
      {
        plugins: [
          wasmModulePlugin,
          svelte({
            compilerOptions: { experimental: { async: true } },
            configFile: false,
            preprocess: vitePreprocess(),
          }),
          svelteTesting(),
        ],
        resolve: { ...componentResolve, conditions: ["node", "import"] },
        ssr: { noExternal: ["bits-ui", "runed", "svelte-toolbelt"] },
        test: {
          environment: "jsdom",
          include: componentTests,
          name: "component",
        },
      },
    ],
  },
});
