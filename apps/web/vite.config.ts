import path from "node:path";

import adapter from "@sveltejs/adapter-cloudflare";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import evlog from "evlog/vite";
import type { Plugin } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

import { aliases } from "../../vite-aliases.js";

const isVitePlugin = (value: unknown): value is Plugin =>
  typeof value === "object" &&
  value !== null &&
  "name" in value &&
  typeof value.name === "string";

const isVitePluginList = (value: unknown): value is Plugin[] =>
  Array.isArray(value) && value.every(isVitePlugin);

const varlockPlugins: unknown = varlockVitePlugin();

if (!isVitePluginList(varlockPlugins)) {
  throw new Error("The varlock Vite plugins have an unexpected shape.");
}

export default defineConfig({
  resolve: {
    alias: {
      ...aliases,
      "@catalyst-v2/db/generated": path.resolve(
        import.meta.dirname,
        "../../packages/db/prisma/generated-cloudflare/client.ts"
      ),
    },
  },
  server: {
    watch: {
      ignored: [
        "**/.cloudflare/**",
        "**/.devtools/**",
        "**/.evlog/**",
        "**/.impeccable/**",
        "**/.turbo/**",
        "**/.wrangler/**",
      ],
    },
  },
  ssr: {
    noExternal: ["@tanstack/svelte-table", "@tanstack/svelte-virtual"],
  },
  plugins: lazyPlugins(() => [
    ...varlockPlugins,
    tailwindcss(),
    sveltekit({
      adapter: adapter(),
      preprocess: vitePreprocess(),
      experimental: { remoteFunctions: true },
      compilerOptions: { experimental: { async: true } },
    }),
    evlog(),
  ]),
});
