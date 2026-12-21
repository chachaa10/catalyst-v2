export default [
  {
    ignores: [
      ".pi/**",
      ".pi-durable/**",
      "**/node_modules/**",
      "**/generated/**",
      "**/.svelte-kit/**",
      "**/.vercel/**",
      "**/dist/**",
      "test-results/**",
      "oxlint/**",
      "apps/web/src/lib/components/ui/**",
      "**/env.ts",
      "**/env.generated.ts",
      "apps/web/src/lib/navigation/app-path.ts",
    ],
  },
  {
    files: [
      "**/*.js",
      "**/*.jsx",
      "**/*.ts",
      "**/*.tsx",
      "**/*.mjs",
      "**/*.cjs",
      "**/*.mts",
      "**/*.cts",
    ],
  },
];
