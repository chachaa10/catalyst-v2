import path from "node:path";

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

const legacyPrefix = "apps/web/src/lib/components/app";

const legacyExactFiles = [
  "apps/web/src/lib/admin/components/page-header.svelte",
  "apps/web/src/lib/admin/components/status-badge.svelte",
  "apps/web/src/lib/admin/components/feedback-state.svelte",
  "apps/web/src/lib/admin/components/confirm-action.svelte",
  "apps/web/src/lib/admin/components/filter-bar.svelte",
  "apps/web/src/lib/admin/components/filter-input.svelte",
  "apps/web/src/lib/admin/components/filter-select.svelte",
  "apps/web/src/lib/admin/components/pager.svelte",
  "apps/web/src/lib/admin/navigation.ts",
  "apps/web/src/lib/admin/page-icons.ts",
  "apps/web/src/lib/admin/identifiers.ts",
  "apps/web/src/lib/features/student/navigation.ts",
  "apps/web/src/lib/features/role-home/components/role-workspace-shell.svelte",
];

const forbiddenLayerPrefixes = [
  "apps/web/src/lib/features/",
  "apps/web/src/lib/admin/",
  "apps/web/src/lib/server/",
];

const shellTypesPath = "apps/web/src/lib/shell/types";

const roleLayouts = {
  admin: { serverRole: "admin", shell: "admin-shell.svelte" },
  adviser: { serverRole: "adviser", shell: "adviser-shell.svelte" },
  auditor: { serverRole: null, shell: "auditor-shell.svelte" },
  "company-representative": {
    serverRole: "representative",
    shell: "employer-shell.svelte",
  },
  student: { serverRole: "student", shell: "student-shell.svelte" },
};

const roleServerDirectories = new Set([
  "admin",
  "adviser",
  "representative",
  "student",
]);

const normalizePath = (value: string) => value.replaceAll("\\", "/");

const withoutExtension = (value: string) =>
  value.replace(/\.(?:[cm]?[jt]sx?|svelte)$/u, "");

const legacyExactStems = new Set(
  legacyExactFiles.map((file) => withoutExtension(file))
);

const resolveImportPath = (fromFile: string, source: string) => {
  if (source.startsWith("#lib/")) {
    return `apps/web/src/lib/${source.slice("#lib/".length)}`;
  }

  if (source.startsWith("@lib/")) {
    return `apps/web/src/lib/${source.slice("@lib/".length)}`;
  }

  if (source.startsWith("$lib/")) {
    return `apps/web/src/lib/${source.slice("$lib/".length)}`;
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
  if (filePath.startsWith("apps/web/src/lib/components/shared/")) {
    return "shared";
  }

  if (filePath.startsWith("apps/web/src/lib/shell/")) {
    return "shell";
  }

  if (filePath.startsWith("apps/web/src/lib/navigation/")) {
    return "navigation";
  }

  return null;
};

const isForbiddenLayerTarget = (resolved: string) =>
  forbiddenLayerPrefixes.some((prefix) => resolved.startsWith(prefix));

const isShellRuntimeImport = (
  layer: string,
  sourceImport: SourceImport,
  resolved: string
) => {
  if (layer !== "shared" && layer !== "navigation") {
    return false;
  }

  if (!resolved.startsWith("apps/web/src/lib/shell/")) {
    return false;
  }

  return !(
    sourceImport.typeOnly && withoutExtension(resolved) === shellTypesPath
  );
};

const legacyTarget = (resolved: string) => {
  const normalized = withoutExtension(resolved);

  if (
    normalized === legacyPrefix ||
    normalized.startsWith(`${legacyPrefix}/`)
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
      return roleLayouts.admin;
    }

    case "adviser": {
      return roleLayouts.adviser;
    }

    case "auditor": {
      return roleLayouts.auditor;
    }

    case "company-representative": {
      return roleLayouts["company-representative"];
    }

    case "student": {
      return roleLayouts.student;
    }

    default: {
      return null;
    }
  }
};

const expectedShellPath = (shell: string) =>
  withoutExtension(`apps/web/src/lib/shell/${shell}`);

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

  return stem === shellTypesPath || stem === expectedShell;
};

const serverRoleDirectoryOf = (resolved: string) => {
  const prefix = "apps/web/src/lib/server/";

  if (!resolved.startsWith(prefix)) {
    return null;
  }

  const [segment] = resolved.slice(prefix.length).split("/");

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
