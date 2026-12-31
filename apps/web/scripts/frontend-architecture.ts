import path from "node:path";

import {
  frontendForbiddenLayerPrefixes,
  frontendLayerPrefixes,
  frontendLegacyExactFiles,
  frontendLegacyPrefix,
  frontendRoleLayouts,
  frontendRoleServerDirectories,
  frontendServerLayerPrefix,
  frontendShellTypesPath,
  frontendWebLibPrefix,
} from "../../../oxlint/plugins/frontend-architecture-config.js";

export interface SourceImport {
  readonly offset: number;
  readonly source: string;
  readonly typeOnly: boolean;
}

export interface ArchitectureIssue {
  readonly column: number;
  readonly file: string;
  readonly line: number;
  readonly message: string;
  readonly rule: string;
}

const STATIC_IMPORT =
  /^\s*(?:import|export)\s+(?<type>type\s+)?(?:[^;]*?\s+from\s+)?["'](?<source>[^"']+)["']/gmu;

const DYNAMIC_IMPORT = /\bimport\(\s*["'](?<source>[^"']+)["']\s*\)/gu;

const roleServerDirectories = new Set(frontendRoleServerDirectories);

const normalizePath = (value: string) => value.replaceAll("\\", "/");

const withoutExtension = (value: string) =>
  value.replace(/\.(?:[cm]?[jt]sx?|svelte)$/u, "");

const legacyExactStems = new Set(
  frontendLegacyExactFiles.map((file) => withoutExtension(file))
);

const resolveImportPath = (fromFile: string, source: string) => {
  if (source.startsWith("#lib/")) {
    return `${frontendWebLibPrefix}${source.slice("#lib/".length)}`;
  }

  if (source.startsWith("@lib/")) {
    return `${frontendWebLibPrefix}${source.slice("@lib/".length)}`;
  }

  if (source.startsWith("$lib/")) {
    return `${frontendWebLibPrefix}${source.slice("$lib/".length)}`;
  }

  if (source.startsWith("@/")) {
    return `apps/web/src/${source.slice("@/".length)}`;
  }

  if (source.startsWith(".")) {
    const base = path.posix.dirname(normalizePath(fromFile));

    return path.posix.normalize(path.posix.join(base, source));
  }

  return null;
};

const toPosition = (source: string, offset: number) => {
  const lines = source.slice(0, offset).split("\n");

  return { column: (lines.at(-1)?.length ?? 0) + 1, line: lines.length };
};

const parseImports = (source: string) => {
  const imports: SourceImport[] = [];

  for (const match of source.matchAll(STATIC_IMPORT)) {
    const specifier = match.groups?.["source"];
    const matchOffset = match.index;

    if (specifier === undefined || matchOffset === undefined) {
      continue;
    }

    imports.push({
      offset: matchOffset + match[0].lastIndexOf(specifier),
      source: specifier,
      typeOnly: match.groups?.["type"] !== undefined,
    });
  }

  for (const match of source.matchAll(DYNAMIC_IMPORT)) {
    const specifier = match.groups?.["source"];
    const matchOffset = match.index;

    if (specifier === undefined || matchOffset === undefined) {
      continue;
    }

    imports.push({
      offset: matchOffset + match[0].lastIndexOf(specifier),
      source: specifier,
      typeOnly: false,
    });
  }

  return imports;
};

const layerOf = (filePath: string) => {
  if (filePath.startsWith(frontendLayerPrefixes.shared)) {
    return "shared";
  }

  if (filePath.startsWith(frontendLayerPrefixes.shell)) {
    return "shell";
  }

  if (filePath.startsWith(frontendLayerPrefixes.navigation)) {
    return "navigation";
  }

  return null;
};

const isForbiddenLayerTarget = (resolved: string) =>
  frontendForbiddenLayerPrefixes.some((prefix) => resolved.startsWith(prefix));

const isShellRuntimeImport = (
  layer: string,
  sourceImport: SourceImport,
  resolved: string
) => {
  if (layer !== "shared" && layer !== "navigation") {
    return false;
  }

  if (!resolved.startsWith(frontendLayerPrefixes.shell)) {
    return false;
  }

  return !(
    sourceImport.typeOnly &&
    withoutExtension(resolved) === frontendShellTypesPath
  );
};

const legacyTarget = (resolved: string) => {
  const normalized = withoutExtension(resolved);

  if (
    normalized === frontendLegacyPrefix ||
    normalized.startsWith(`${frontendLegacyPrefix}/`)
  ) {
    return resolved;
  }

  return legacyExactStems.has(normalized) ? resolved : null;
};

const roleGroupOf = (filePath: string) => {
  const match =
    /^apps\/web\/src\/routes\/\((?<group>[^)]+)\)\/(?<rest>.+)$/u.exec(
      filePath
    );

  const group = match?.groups?.["group"];

  const rest = match?.groups?.["rest"];

  if (group === undefined || rest === undefined) {
    return null;
  }

  return { group, rest };
};

const roleLayoutFor = (group: string) => {
  switch (group) {
    case "admin": {
      return frontendRoleLayouts.admin;
    }

    case "adviser": {
      return frontendRoleLayouts.adviser;
    }

    case "auditor": {
      return frontendRoleLayouts.auditor;
    }

    case "company-representative": {
      return frontendRoleLayouts["company-representative"];
    }

    case "student": {
      return frontendRoleLayouts.student;
    }

    default: {
      return null;
    }
  }
};

const expectedShellPath = (shell: string) =>
  withoutExtension(`${frontendLayerPrefixes.shell}${shell}`);

const isAllowedLayoutTypeImport = (
  source: string,
  resolved: string | null,
  expectedShell: string
) => {
  if (source === "svelte") {
    return true;
  }

  if (source.startsWith("./") || source.startsWith("../")) {
    return true;
  }

  if (resolved === null) {
    return false;
  }

  const stem = withoutExtension(resolved);

  return stem === frontendShellTypesPath || stem === expectedShell;
};

const serverRoleDirectoryOf = (resolved: string) => {
  if (!resolved.startsWith(frontendServerLayerPrefix)) {
    return null;
  }

  const [segment] = resolved.slice(frontendServerLayerPrefix.length).split("/");

  if (segment === undefined || !roleServerDirectories.has(segment)) {
    return null;
  }

  return segment;
};

const layerIssues = (
  filePath: string,
  source: string,
  imports: readonly SourceImport[]
) => {
  const layer = layerOf(filePath);

  if (layer === null) {
    return [];
  }

  const issues: ArchitectureIssue[] = [];

  for (const sourceImport of imports) {
    const resolved = resolveImportPath(filePath, sourceImport.source);

    if (resolved === null) {
      continue;
    }

    const forbidden = isForbiddenLayerTarget(resolved);
    const shellRuntime = isShellRuntimeImport(layer, sourceImport, resolved);

    if (!forbidden && !shellRuntime) {
      continue;
    }

    const { column, line } = toPosition(source, sourceImport.offset);

    issues.push({
      column,
      file: filePath,
      line,
      message: `${layer} must not import ${sourceImport.source}.`,
      rule: "frontend-layer-imports",
    });
  }

  return issues;
};

const legacyIssues = (
  filePath: string,
  source: string,
  imports: readonly SourceImport[]
) => {
  const issues: ArchitectureIssue[] = [];

  for (const sourceImport of imports) {
    const resolved = resolveImportPath(filePath, sourceImport.source);

    if (resolved === null || legacyTarget(resolved) === null) {
      continue;
    }

    const { column, line } = toPosition(source, sourceImport.offset);

    issues.push({
      column,
      file: filePath,
      line,
      message: `${sourceImport.source} is a legacy frontend path.`,
      rule: "no-legacy-frontend-imports",
    });
  }

  return issues;
};

const layoutIssues = (
  filePath: string,
  source: string,
  imports: readonly SourceImport[]
) => {
  if (path.posix.basename(filePath) !== "+layout.svelte") {
    return [];
  }

  const location = roleGroupOf(filePath);

  if (location === null) {
    return [];
  }

  const layout = roleLayoutFor(location.group);

  if (layout === null) {
    return [];
  }

  const issues: ArchitectureIssue[] = [];
  const expectedShell = expectedShellPath(layout.shell);
  let importedShell = false;

  for (const sourceImport of imports) {
    const resolved = resolveImportPath(filePath, sourceImport.source);

    if (
      sourceImport.typeOnly &&
      isAllowedLayoutTypeImport(sourceImport.source, resolved, expectedShell)
    ) {
      continue;
    }

    if (
      !sourceImport.typeOnly &&
      resolved !== null &&
      withoutExtension(resolved) === expectedShell
    ) {
      importedShell = true;
      continue;
    }

    const { column, line } = toPosition(source, sourceImport.offset);

    issues.push({
      column,
      file: filePath,
      line,
      message: `Role layout must only import ${layout.shell} and local types.`,
      rule: "role-layout-shell-only",
    });
  }

  if (!importedShell) {
    issues.push({
      column: 1,
      file: filePath,
      line: 1,
      message: `Role layout must import ${layout.shell}.`,
      rule: "role-layout-shell-only",
    });
  }

  return issues;
};

const layoutServerIssues = (
  filePath: string,
  source: string,
  imports: readonly SourceImport[]
) => {
  if (path.posix.basename(filePath) !== "+layout.server.ts") {
    return [];
  }

  const location = roleGroupOf(filePath);

  if (location === null) {
    return [];
  }

  const layout = roleLayoutFor(location.group);

  if (layout === null) {
    return [];
  }

  const issues: ArchitectureIssue[] = [];

  for (const sourceImport of imports) {
    const resolved = resolveImportPath(filePath, sourceImport.source);

    if (resolved === null) {
      continue;
    }

    const serverRole = serverRoleDirectoryOf(resolved);

    if (serverRole === null || serverRole === layout.serverRole) {
      continue;
    }

    const { column, line } = toPosition(source, sourceImport.offset);

    issues.push({
      column,
      file: filePath,
      line,
      message: "Role layout must not import another role server bridge.",
      rule: "role-layout-cross-role-server",
    });
  }

  return issues;
};

export const checkSource = (filePath: string, source: string) => {
  const normalizedFile = normalizePath(filePath);
  const imports = parseImports(source);

  return [
    ...layerIssues(normalizedFile, source, imports),
    ...legacyIssues(normalizedFile, source, imports),
    ...layoutIssues(normalizedFile, source, imports),
    ...layoutServerIssues(normalizedFile, source, imports),
  ];
};
