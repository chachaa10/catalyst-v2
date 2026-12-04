import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import evlog from "evlog/vite";
import { defineConfig } from "vite";

import { aliases } from "../../vite-aliases.js";

export default defineConfig({
  resolve: { alias: aliases },
  ssr: {
    noExternal: ["@tanstack/svelte-table"],
  },
  plugins: [
    varlockVitePlugin({ ssrInjectMode: "resolved-env" }),
    tailwindcss(),
    sveltekit({
      adapter: adapter({ runtime: "nodejs24.x" }),
      preprocess: vitePreprocess(),
    }),
    evlog(),
  ],
});
