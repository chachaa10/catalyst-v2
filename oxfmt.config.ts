import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

// The docs set and the root notes are the confirmed source of truth. The
// formatter must not reflow them, so markdown stays out of the format pass.
export default defineConfig({
  ...ultracite,
  ignorePatterns: [...(ultracite.ignorePatterns ?? []), "docs/**", "**/*.md"],
});
