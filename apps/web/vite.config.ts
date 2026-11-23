import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import evlog from "evlog/vite";
import { defineConfig } from "vite";

export default defineConfig({
  ssr: {
    // The package contains .svelte files. Node cannot resolve their imports.
    // Vite must process the package for the server render.
    noExternal: ["@tanstack/svelte-table"],
  },
  plugins: [
    varlockVitePlugin({ ssrInjectMode: "resolved-env" }),
    tailwindcss(),
    sveltekit({
      adapter: adapter({ runtime: "nodejs24.x" }),
      preprocess: vitePreprocess(),
    }),
    evlog({ service: "catalyst-v2-web" }),
  ],
});
