import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import svelte from "eslint-plugin-svelte";
import svelteParser from "svelte-eslint-parser";

const [setupPlugin, setupSvelte, setupSvelteScript] =
  svelte.configs["flat/base"];

const recommended = svelte.configs["flat/recommended"].at(-1);

export default [
  {
    ignores: ["**/.svelte-kit/**", "**/dist/**", "**/node_modules/**"],
  },
  setupPlugin,
  setupSvelte,
  setupSvelteScript,
  {
    ...recommended,
    files: ["**/*.svelte"],
  },
  {
    files: ["**/*.svelte"],
    plugins: { "@typescript-eslint": tsPlugin },
    rules: {
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["**/lib/components/ui/**/*.svelte"],
    rules: {
      "@typescript-eslint/consistent-type-assertions": "off",
    },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.js", "**/*.svelte.ts"],
    languageOptions: {
      parser: svelteParser,
      parserOptions: {
        extraFileExtensions: [".svelte"],
        parser: tsParser,
      },
    },
  },
];
