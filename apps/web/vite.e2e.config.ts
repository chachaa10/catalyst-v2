import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { defineConfig } from "vite-plus";

import baseConfig from "./vite.config.ts";

const warmupFiles = [
  "./src/routes/design-system/+layout.svelte",
  "./src/routes/design-system/+page.svelte",
];

const sourceRoot = path.resolve(import.meta.dirname, "src");
const excludedPrefixes = [".", "/", "$", "#", "@/", "node:", "@catalyst-v2/"];

const isServerOnly = (file: string) =>
  file.includes("/test/") ||
  file.includes("/tests/") ||
  file.startsWith("lib/server/") ||
  file.includes("/lib/server/") ||
  file.endsWith(".d.ts") ||
  file.endsWith(".server.ts") ||
  file.endsWith(".remote.ts") ||
  file.endsWith(".test.ts") ||
  file.endsWith(".spec.ts") ||
  file === "env.generated.ts" ||
  /\/\+.*\.server\.[jt]s$/u.test(file);

const sourceFiles = () =>
  readdirSync(sourceRoot, { encoding: "utf-8", recursive: true });

const scriptContent = (file: string, source: string) =>
  file.endsWith(".svelte")
    ? [...source.matchAll(/<script\b[^>]*>(?<body>[\s\S]*?)<\/script>/gu)].map(
        (match) => match.groups?.["body"] ?? ""
      )
    : [source];

const stripComments = (source: string) =>
  source
    .replaceAll(/\/\*[\s\S]*?\*\//gu, "")
    .replaceAll(/(?<separator>^|\n)\s*\/\/.*(?=\n|$)/gu, "$<separator>");

const importPattern =
  /\b(?:import|export)\b[^;]*?\bfrom\s*["'](?<from>[^"']+)["']|\bimport\s*["'](?<sideEffect>[^"']+)["']|\bimport\s*\(\s*["'](?<dynamic>[^"']+)["']\s*\)/gu;

const typeOnlyImportPattern = /\b(?:import|export)\s+type\b/u;

const isBareSpecifier = (specifier: string) =>
  !excludedPrefixes.some((prefix) => specifier.startsWith(prefix));

const packageExists = (specifier: string) => {
  const [first, second] = specifier.split("/");

  if (first === undefined) {
    return false;
  }

  const name = first.startsWith("@") ? `${first}/${second ?? ""}` : first;

  return existsSync(
    path.join(import.meta.dirname, "node_modules", name, "package.json")
  );
};

const specifierOf = (match: RegExpExecArray) =>
  match.groups?.["from"] ??
  match.groups?.["sideEffect"] ??
  match.groups?.["dynamic"];

const importedSpecifiers = (file: string) => {
  const found: string[] = [];

  for (const script of scriptContent(file, readFileSync(file, "utf-8"))) {
    for (const match of stripComments(script).matchAll(importPattern)) {
      const specifier = specifierOf(match);

      if (
        specifier !== undefined &&
        !typeOnlyImportPattern.test(match[0]) &&
        isBareSpecifier(specifier) &&
        packageExists(specifier)
      ) {
        found.push(specifier);
      }
    }
  }

  return found;
};

const clientDependencies = () => {
  const specifiers = new Set<string>();

  for (const file of sourceFiles()) {
    const relative = file.split(path.sep).join("/");

    if (!/\.(?:svelte|[jt]s)$/u.test(relative) || isServerOnly(relative)) {
      continue;
    }

    for (const specifier of importedSpecifiers(path.join(sourceRoot, file))) {
      specifiers.add(specifier);
    }
  }

  return [...specifiers].toSorted((left, right) => left.localeCompare(right));
};

export default defineConfig({
  ...baseConfig,
  environments: {
    client: { dev: { sourcemap: false } },
    ssr: { dev: { preTransformRequests: true, sourcemap: false } },
  },
  optimizeDeps: {
    include: clientDependencies(),
  },
  server: {
    hmr: false,
    warmup: {
      clientFiles: warmupFiles,
      ssrFiles: [
        ...warmupFiles,
        "./src/hooks.server.ts",
        "./src/lib/features/design-system/catalog.remote.ts",
        "./src/services.ts",
      ],
    },
  },
});
