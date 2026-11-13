import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import svelte from "ultracite/oxlint/svelte";

export default defineConfig({
  extends: [core, svelte],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    "apps/web/src/lib/components/ui/**/*.svelte",
  ],
});
