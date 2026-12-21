export const languageLoaders = {
  bash: async () => await import("shiki/langs/shellscript.mjs"),
  css: async () => await import("shiki/langs/css.mjs"),
  diff: async () => await import("shiki/langs/diff.mjs"),
  html: async () => await import("shiki/langs/html.mjs"),
  javascript: async () => await import("shiki/langs/javascript.mjs"),
  json: async () => await import("shiki/langs/json.mjs"),
  jsx: async () => await import("shiki/langs/jsx.mjs"),
  markdown: async () => await import("shiki/langs/markdown.mjs"),
  python: async () => await import("shiki/langs/python.mjs"),
  sql: async () => await import("shiki/langs/sql.mjs"),
  svelte: async () => await import("shiki/langs/svelte.mjs"),
  tsx: async () => await import("shiki/langs/tsx.mjs"),
  typescript: async () => await import("shiki/langs/typescript.mjs"),
  yaml: async () => await import("shiki/langs/yaml.mjs"),
};

export const languageAliases = {
  js: "javascript",
  md: "markdown",
  py: "python",
  sh: "bash",
  shell: "bash",
  shellscript: "bash",
  ts: "typescript",
  yml: "yaml",
  zsh: "bash",
} as const satisfies Record<string, keyof typeof languageLoaders>;
