import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const normalize = (value) => value.replaceAll("\\", "/");

const isString = (value) =>
  value !== null && value !== undefined && value.constructor === String;

const moduleLayerOf = (filename) => {
  const match =
    /(?:^|\/)modules\/(?<moduleName>[^/]+)\/(?<layer>persistence|application)\//u.exec(
      normalize(filename)
    );

  const groups = match?.groups;

  if (groups === undefined) {
    return null;
  }

  return { layer: groups.layer, moduleName: groups.moduleName };
};

const resolveCoreSource = (filename, source) => {
  if (source.startsWith("@core/")) {
    return `/packages/core/src/${source.slice("@core/".length)}`;
  }

  if (source.startsWith(".")) {
    const base = path.posix.dirname(path.posix.normalize(normalize(filename)));

    return path.posix.normalize(path.posix.join(base, source));
  }

  return null;
};

const persistencePublicImports = defineRule({
  create(context) {
    const info = moduleLayerOf(context.physicalFilename);

    if (info === null || info.layer !== "persistence") {
      return {};
    }

    const check = (node) => {
      const source = node.source?.value;

      if (!isString(source)) {
        return;
      }

      const resolved = resolveCoreSource(context.physicalFilename, source);

      if (resolved === null) {
        return;
      }

      const match =
        /(?:^|\/)modules\/(?<targetModule>[^/]+)\/(?<rest>.+)$/u.exec(resolved);

      const groups = match?.groups;

      if (groups === undefined) {
        return;
      }

      const { targetModule } = groups;

      if (targetModule === info.moduleName) {
        return;
      }

      const clean = groups.rest.replace(/\.(?:[cm]?[jt]sx?)$/u, "");

      if (clean === `${targetModule}.public`) {
        return;
      }

      context.report({ messageId: "internal", node });
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
    };
  },
  meta: {
    docs: {
      description:
        "Reject persistence importing another module through non-public internals.",
    },
    messages: {
      internal:
        "Import another module through its public facade, not its internals.",
    },
    schema: [],
    type: "problem",
  },
});

const rawWriteHelpers = new Set(["appendAuditRow", "appendNoticeOutbox"]);

const writeHelperModuleOf = (filename, source) => {
  const publicPrefix = "@catalyst-v2/core/";

  if (source.startsWith(publicPrefix)) {
    return source.slice(publicPrefix.length).split("/")[0];
  }

  const resolved = resolveCoreSource(filename, source);

  if (resolved === null) {
    return null;
  }

  return (
    /(?:^|\/)modules\/(?<moduleName>[^/]+)\//u.exec(resolved)?.groups
      ?.moduleName ?? null
  );
};

const isRawWriteSpecifier = (specifier) => {
  if (
    specifier.type !== "ImportSpecifier" &&
    specifier.type !== "ExportSpecifier"
  ) {
    return false;
  }

  const name = specifier.imported ?? specifier.local;
  const imported = name.type === "Identifier" ? name.name : String(name.value);

  return rawWriteHelpers.has(imported);
};

const persistenceNoRawWrites = defineRule({
  create(context) {
    const info = moduleLayerOf(context.physicalFilename);

    if (info === null || info.layer !== "persistence") {
      return {};
    }

    const check = (node) => {
      const source = node.source?.value;

      if (!isString(source)) {
        return;
      }

      const targetModule = writeHelperModuleOf(
        context.physicalFilename,
        source
      );

      if (targetModule === null || targetModule === info.moduleName) {
        return;
      }

      if ((node.specifiers ?? []).some(isRawWriteSpecifier)) {
        context.report({ messageId: "rawWrite", node });
      }
    };

    return {
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
    };
  },
  meta: {
    docs: {
      description:
        "Reject persistence writing another module's audit or outbox rows.",
    },
    messages: {
      rawWrite:
        "Return a typed event from persistence and replay it in the application use case.",
    },
    schema: [],
    type: "problem",
  },
});

const applicationNoPersistence = defineRule({
  create(context) {
    const info = moduleLayerOf(context.physicalFilename);

    if (info === null || info.layer !== "application") {
      return {};
    }

    const check = (node) => {
      const source = node.source?.value;

      if (!isString(source)) {
        return;
      }

      const resolved = resolveCoreSource(context.physicalFilename, source);

      if (resolved === null) {
        return;
      }

      if (/(?:^|\/)persistence(?:\/|$)/u.test(resolved)) {
        context.report({ messageId: "persistence", node });
      }
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
    };
  },
  meta: {
    docs: {
      description: "Reject application code importing persistence adapters.",
    },
    messages: {
      persistence: "Application code must not import persistence adapters.",
    },
    schema: [],
    type: "problem",
  },
});

const rawDatabaseHelpers = new Set([
  "repositoryOnActiveDatabase",
  "withActiveDatabase",
]);

const applicationDatabaseAccessAllowed = (filename) => {
  const normalized = normalize(filename);

  return (
    /(?:^|\/)packages\/core\/src\/modules\/[^/]+\/application\/transaction\.ts$/u.test(
      normalized
    ) ||
    /(?:^|\/)packages\/core\/src\/modules\/identity\/application\/reissue-invitation\.ts$/u.test(
      normalized
    ) ||
    /(?:^|\/)packages\/core\/src\/modules\/verification\/application\/legacy-workflow-support\.ts$/u.test(
      normalized
    )
  );
};

const isSharedTransactionModule = (filename, source) => {
  const resolved = resolveCoreSource(filename, source);

  if (resolved === null) {
    return false;
  }

  return /(?:^|\/)packages\/core\/src\/shared\/transaction(?:\.[cm]?[jt]sx?)?$/u.test(
    normalize(resolved)
  );
};

const rawDatabaseImport = (node) => {
  if (node.type === "ImportNamespaceSpecifier") {
    return true;
  }

  if (node.type === "ImportDefaultSpecifier") {
    return true;
  }

  if (node.type !== "ImportSpecifier" && node.type !== "ExportSpecifier") {
    return false;
  }

  const imported = node.imported ?? node.local;

  const name =
    imported.type === "Identifier" ? imported.name : String(imported.value);

  return rawDatabaseHelpers.has(name);
};

const applicationNoDatabaseAccess = defineRule({
  create(context) {
    const info = moduleLayerOf(context.physicalFilename);

    if (
      info === null ||
      info.layer !== "application" ||
      applicationDatabaseAccessAllowed(context.physicalFilename)
    ) {
      return {};
    }

    const check = (node) => {
      const source = node.source?.value;

      if (
        !isString(source) ||
        !isSharedTransactionModule(context.physicalFilename, source)
      ) {
        return;
      }

      if (node.exportKind === "type" || node.importKind === "type") {
        return;
      }

      if (node.type === "ExportAllDeclaration") {
        context.report({ messageId: "database", node });

        return;
      }

      const specifiers = node.specifiers ?? [];

      if (specifiers.some(rawDatabaseImport)) {
        context.report({ messageId: "database", node });
      }
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
    };
  },
  meta: {
    docs: {
      description:
        "Reject application code importing raw database helpers from the shared transaction module.",
    },
    messages: {
      database:
        "Application code must use a port instead of accessing the database directly.",
    },
    schema: [],
    type: "problem",
  },
});

const isTransactionServiceFile = (filename) =>
  /(?:^|\/)packages\/core\/src\/shared\/transaction\.ts$/u.test(
    normalize(filename)
  );

const memberPropertyName = (member) => {
  if (member.computed) {
    return member.property.type === "Literal" && isString(member.property.value)
      ? member.property.value
      : null;
  }

  return member.property.type === "Identifier" ? member.property.name : null;
};

const transactionServiceOnly = defineRule({
  create(context) {
    if (isTransactionServiceFile(context.physicalFilename)) {
      return {};
    }

    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type !== "MemberExpression" &&
          callee.type !== "OptionalMemberExpression"
        ) {
          return;
        }

        if (memberPropertyName(callee) === "$transaction") {
          context.report({ messageId: "transaction", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Reject transactions opened outside the shared service.",
    },
    messages: {
      transaction:
        "Open transactions only through the shared transaction service.",
    },
    schema: [],
    type: "problem",
  },
});

const unwrapType = (node) => {
  if (
    node !== null &&
    node !== undefined &&
    ["TSOptionalType", "TSParenthesizedType", "TSRestType"].includes(node.type)
  ) {
    return unwrapType(node.typeAnnotation);
  }

  return node ?? null;
};

const collectAliases = (ast) => {
  const aliases = new Map();

  for (const statement of ast.body) {
    const declaration =
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement;

    if (declaration?.type === "TSTypeAliasDeclaration") {
      aliases.set(declaration.id.name, declaration.typeAnnotation);
    }
  }

  return aliases;
};

const collectTypeImports = (ast) => {
  const imports = new Map();

  for (const statement of ast.body) {
    if (statement.type !== "ImportDeclaration") {
      continue;
    }

    for (const specifier of statement.specifiers) {
      if (specifier.type !== "ImportSpecifier") {
        continue;
      }

      const imported =
        specifier.imported.type === "Identifier"
          ? specifier.imported.name
          : String(specifier.imported.value);

      imports.set(specifier.local.name, {
        imported,
        source: statement.source.value,
      });
    }
  }

  return imports;
};

const tagFromTypeMember = (member) => {
  const inner = unwrapType(member);

  if (inner?.type === "TSTypeReference") {
    if (inner.typeName.type === "Identifier") {
      return inner.typeName.name;
    }

    if (inner.typeName.type === "TSQualifiedName") {
      return inner.typeName.right.name;
    }

    return null;
  }

  if (
    inner?.type === "TSLiteralType" &&
    inner.literal.type === "Literal" &&
    isString(inner.literal.value)
  ) {
    return inner.literal.value;
  }

  return null;
};

const tagsFromTypeNode = (typeNode) => {
  const node = unwrapType(typeNode);

  if (node === null) {
    return null;
  }

  if (node.type === "TSUnionType") {
    const tags = [];

    for (const member of node.types) {
      const tag = tagFromTypeMember(member);

      if (tag !== null) {
        tags.push(tag);
      }
    }

    return tags.length > 0 ? tags : null;
  }

  if (node.type === "TSTypeReference" && node.typeName.type === "Identifier") {
    return [node.typeName.name];
  }

  return null;
};

const tagsFromUnionText = (text) => {
  const tags = [];

  for (const part of text.split("|")) {
    const trimmed = part.trim();

    if (trimmed === "") {
      continue;
    }

    const stringMatch = /^["'](?<value>[^"']+)["']$/u.exec(trimmed);

    if (stringMatch?.groups !== undefined) {
      tags.push(stringMatch.groups.value);
      continue;
    }

    const identifierMatch = /^(?<value>[A-Za-z_$][\w$]*)/u.exec(trimmed);

    if (identifierMatch?.groups !== undefined) {
      tags.push(identifierMatch.groups.value);
    }
  }

  return tags.length > 0 ? tags : null;
};

const findTypeAliasBody = (text, name) => {
  const pattern = new RegExp(
    `(?:export\\s+)?type\\s+${name}\\s*=\\s*(?<body>[\\s\\S]*?);`,
    "u"
  );

  return pattern.exec(text)?.groups?.body ?? null;
};

const findExportSpecifier = (text, name) => {
  const blockPattern =
    /export\s+(?:type\s+)?\{(?<names>[\s\S]*?)\}\s+from\s+["'](?<source>[^"']+)["']/gu;

  for (const match of text.matchAll(blockPattern)) {
    const { names, source } = match.groups ?? {};

    if (names === undefined || source === undefined) {
      continue;
    }

    for (const entry of names.split(",")) {
      const trimmed = entry.trim();

      if (trimmed === "") {
        continue;
      }

      const parts = trimmed.split(/\s+as\s+/u);
      const original = parts[0].trim();
      const alias = (parts[1] ?? parts[0]).trim();

      if (alias === name) {
        return { name: original, source };
      }
    }
  }

  return null;
};

const findRepoRoot = (filename) => {
  let current = path.resolve(path.dirname(normalize(filename)));

  while (true) {
    if (existsSync(path.join(current, "packages/core/package.json"))) {
      return current;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return null;
    }

    current = parent;
  }
};

const withExtension = (base) => {
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
  ]) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
};

const resolveModule = (source, fromFile, root) => {
  const normalizedFrom = normalize(fromFile);

  if (source.startsWith(".")) {
    return withExtension(path.resolve(path.dirname(normalizedFrom), source));
  }

  if (source.startsWith("@core/")) {
    return withExtension(
      path.join(root, "packages/core/src", source.slice("@core/".length))
    );
  }

  if (!source.startsWith("@catalyst-v2/core/")) {
    return null;
  }

  const subpath = source.slice("@catalyst-v2/core/".length);
  const packageJsonPath = path.join(root, "packages/core/package.json");

  if (!existsSync(packageJsonPath)) {
    return null;
  }

  const parsed = JSON.parse(readFileSync(packageJsonPath, "utf-8"));

  if (subpath === "") {
    return withExtension(path.join(root, "packages/core/src/index.ts"));
  }

  const target = parsed?.exports?.[`./${subpath}`];

  if (!isString(target)) {
    return null;
  }

  return withExtension(path.resolve(path.join(root, "packages/core"), target));
};

const resolveExportedTypeText = (name, filePath, root, seen) => {
  const key = `${filePath}:${name}`;

  if (seen.has(key) || !existsSync(filePath)) {
    return null;
  }

  seen.add(key);

  const text = readFileSync(filePath, "utf-8");
  const body = findTypeAliasBody(text, name);

  if (body !== null) {
    return body;
  }

  const specifier = findExportSpecifier(text, name);

  if (specifier !== null) {
    const next = resolveModule(specifier.source, filePath, root);

    if (next !== null) {
      return resolveExportedTypeText(specifier.name, next, root, seen);
    }
  }

  const starPattern = /export\s+\*\s+from\s+["'](?<source>[^"']+)["']/gu;

  for (const match of text.matchAll(starPattern)) {
    const { source } = match.groups ?? {};

    if (source === undefined) {
      continue;
    }

    const next = resolveModule(source, filePath, root);

    if (next !== null) {
      const found = resolveExportedTypeText(name, next, root, seen);

      if (found !== null) {
        return found;
      }
    }
  }

  return null;
};

const enclosingFunction = (node, sourceCode) => {
  const ancestors = sourceCode.getAncestors(node);

  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const candidate = ancestors[index];

    if (
      [
        "ArrowFunctionExpression",
        "FunctionDeclaration",
        "FunctionExpression",
      ].includes(candidate.type)
    ) {
      return candidate;
    }
  }

  return null;
};

const enclosingFunctionName = (node, sourceCode) => {
  const ancestors = sourceCode.getAncestors(node);

  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const candidate = ancestors[index];

    if (
      candidate.type === "FunctionDeclaration" &&
      candidate.id?.type === "Identifier"
    ) {
      return candidate.id.name;
    }

    if (
      candidate.type === "VariableDeclarator" &&
      candidate.id.type === "Identifier"
    ) {
      return candidate.id.name;
    }
  }

  return null;
};

const parameterTypeFrom = (param) =>
  param?.type === "Identifier"
    ? unwrapType(param.typeAnnotation?.typeAnnotation ?? null)
    : null;

const parameterType = (node, sourceCode, name) => {
  const fn = enclosingFunction(node, sourceCode);

  if (fn === null) {
    return null;
  }

  const index = fn.params.findIndex(
    (param) => param.type === "Identifier" && param.name === name
  );

  if (index === -1) {
    return null;
  }

  const ownType = parameterTypeFrom(fn.params[index]);

  if (ownType !== null) {
    return ownType;
  }

  const ancestors = sourceCode.getAncestors(node);

  for (let cursor = ancestors.length - 1; cursor >= 0; cursor -= 1) {
    const candidate = ancestors[cursor];
    const annotation = candidate.id?.typeAnnotation?.typeAnnotation;

    if (
      candidate.type === "VariableDeclarator" &&
      annotation?.type === "TSFunctionType"
    ) {
      return parameterTypeFrom(annotation.params[index]);
    }
  }

  return null;
};

const tagDiscriminantObject = (discriminant) => {
  const node =
    discriminant.type === "TSAsExpression"
      ? discriminant.expression
      : discriminant;

  if (
    node.type !== "MemberExpression" &&
    node.type !== "OptionalMemberExpression"
  ) {
    return null;
  }

  if (memberPropertyName(node) !== "_tag") {
    return null;
  }

  return node.object.type === "Identifier" ? node.object.name : null;
};

const resolveExpectedTags = (node, sourceCode, filename, aliases, imports) => {
  const objectName = tagDiscriminantObject(node.discriminant);

  if (objectName === null) {
    return null;
  }

  const typeNode = parameterType(node, sourceCode, objectName);

  if (typeNode === null) {
    return null;
  }

  if (typeNode.type === "TSUnionType") {
    return tagsFromTypeNode(typeNode);
  }

  if (
    typeNode.type !== "TSTypeReference" ||
    typeNode.typeName.type !== "Identifier"
  ) {
    return null;
  }

  const typeName = typeNode.typeName.name;
  const localAlias = aliases.get(typeName);

  if (localAlias !== undefined) {
    return tagsFromTypeNode(localAlias);
  }

  const imported = imports.get(typeName);

  if (imported === undefined) {
    return null;
  }

  const root = findRepoRoot(filename);

  if (root === null) {
    return null;
  }

  const target = resolveModule(imported.source, filename, root);

  if (target === null) {
    return null;
  }

  const body = resolveExportedTypeText(
    imported.imported,
    target,
    root,
    new Set()
  );

  return body === null ? null : tagsFromUnionText(body);
};

const caseTags = (node) => {
  const tags = new Set();

  for (const switchCase of node.cases) {
    if (
      switchCase.type === "SwitchCase" &&
      switchCase.test?.type === "Literal" &&
      isString(switchCase.test.value)
    ) {
      tags.add(switchCase.test.value);
    }
  }

  return tags;
};

const hasNeverDefault = (node, sourceCode) => {
  const defaultClause = node.cases.find(
    (candidate) => candidate.type === "SwitchCase" && candidate.test === null
  );

  if (defaultClause === undefined) {
    return false;
  }

  return /(?:unreachable|assertNever|never)\s*\(/u.test(
    sourceCode.getText(defaultClause)
  );
};

const exhaustiveErrorMapping = defineRule({
  create(context) {
    const { sourceCode } = context;
    const aliases = collectAliases(sourceCode.ast);
    const imports = collectTypeImports(sourceCode.ast);

    const reportSwitch = (node) => {
      const objectName = tagDiscriminantObject(node.discriminant);

      if (objectName === null) {
        return;
      }

      const fnName = enclosingFunctionName(node, sourceCode);

      if (
        !/error|failure/iu.test(objectName) &&
        !/error|failure/iu.test(fnName ?? "") &&
        !/error-mapping/iu.test(normalize(context.physicalFilename))
      ) {
        return;
      }

      const expected = resolveExpectedTags(
        node,
        sourceCode,
        context.physicalFilename,
        aliases,
        imports
      );

      if (expected === null) {
        if (!hasNeverDefault(node, sourceCode)) {
          context.report({ messageId: "missingDefault", node });
        }

        return;
      }

      const cases = caseTags(node);
      const missing = expected.filter((tag) => !cases.has(tag));

      if (missing.length > 0) {
        context.report({
          data: { missing: missing.join(", ") },
          messageId: "missingCase",
          node,
        });
      }
    };

    return { SwitchStatement: reportSwitch };
  },
  meta: {
    docs: {
      description: "Require error mappings to cover every error tag.",
    },
    messages: {
      missingCase: "Map every error tag in the switch. Missing: {{missing}}.",
      missingDefault: "Error mapping switch needs a default unreachable guard.",
    },
    schema: [],
    type: "problem",
  },
});

const webPathOf = (filename) => {
  const normalized = normalize(filename);

  if (normalized.startsWith("apps/web/src/")) {
    return normalized;
  }

  const marker = "/apps/web/src/";
  const index = normalized.lastIndexOf(marker);

  return index === -1
    ? normalized
    : `apps/web/src/${normalized.slice(index + marker.length)}`;
};

const resolveWebSource = (filename, source) => {
  const normalized = normalize(source);

  if (normalized.startsWith("#lib/")) {
    return `apps/web/src/lib/${normalized.slice("#lib/".length)}`;
  }

  if (normalized.startsWith("@lib/")) {
    return `apps/web/src/lib/${normalized.slice("@lib/".length)}`;
  }

  if (normalized.startsWith("$lib/")) {
    return `apps/web/src/lib/${normalized.slice("$lib/".length)}`;
  }

  if (normalized.startsWith("@/")) {
    return `apps/web/src/${normalized.slice("@/".length)}`;
  }

  if (normalized.startsWith(".")) {
    const resolved = path.posix.normalize(
      path.posix.join(path.posix.dirname(normalize(filename)), normalized)
    );

    return webPathOf(resolved);
  }

  return null;
};

const withoutWebExtension = (value) =>
  value.replace(/\.(?:[cm]?[jt]sx?|svelte)$/u, "");

const nodeSource = (node) => {
  const value = node.source?.value;

  return isString(value) ? value : null;
};

const isTypeOnlyNode = (node) => {
  if (node.importKind === "type" || node.exportKind === "type") {
    return true;
  }

  const specifiers = node.specifiers ?? [];

  return (
    specifiers.length > 0 &&
    specifiers.every(
      (specifier) =>
        specifier.importKind === "type" || specifier.exportKind === "type"
    )
  );
};

const frontendLayerOf = (webPath) => {
  if (webPath.startsWith("apps/web/src/lib/components/shared/")) {
    return "shared";
  }

  if (webPath.startsWith("apps/web/src/lib/shell/")) {
    return "shell";
  }

  if (webPath.startsWith("apps/web/src/lib/navigation/")) {
    return "navigation";
  }

  return null;
};

const frontendForbiddenLayerPrefixes = [
  "apps/web/src/lib/features/",
  "apps/web/src/lib/admin/",
  "apps/web/src/lib/server/",
];

const isFrontendForbiddenLayerTarget = (resolved) =>
  frontendForbiddenLayerPrefixes.some((prefix) => resolved.startsWith(prefix));

const frontendShellTypesPath = "apps/web/src/lib/shell/types";

const isShellRuntimeImport = (layer, typeOnly, resolved) => {
  if (layer !== "shared" && layer !== "navigation") {
    return false;
  }

  if (!resolved.startsWith("apps/web/src/lib/shell/")) {
    return false;
  }

  return !(
    typeOnly && withoutWebExtension(resolved) === frontendShellTypesPath
  );
};

const frontendLayerImports = defineRule({
  create(context) {
    const filename = context.physicalFilename;
    const webPath = webPathOf(filename);
    const layer = frontendLayerOf(webPath);

    if (layer === null) {
      return {};
    }

    const check = (node) => {
      const source = nodeSource(node);

      if (!isString(source)) {
        return;
      }

      const resolved = resolveWebSource(filename, source);

      if (resolved === null) {
        return;
      }

      const forbidden = isFrontendForbiddenLayerTarget(resolved);

      const shellRuntime = isShellRuntimeImport(
        layer,
        isTypeOnlyNode(node),
        resolved
      );

      if (forbidden || shellRuntime) {
        context.report({ messageId: "layer", node });
      }
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
    };
  },
  meta: {
    docs: {
      description:
        "Keep frontend shell, shared UI and navigation free of feature, admin, server and shell runtime imports.",
    },
    messages: {
      layer:
        "Keep shell, shared UI and navigation free of feature, admin, server and shell runtime imports.",
    },
    schema: [],
    type: "problem",
  },
});

const frontendLegacyPrefix = "apps/web/src/lib/components/app";

const frontendLegacyExactStems = new Set(
  [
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
  ].map((file) => withoutWebExtension(file))
);

const isFrontendLegacyTarget = (resolved) => {
  const normalized = withoutWebExtension(resolved);

  if (
    normalized === frontendLegacyPrefix ||
    normalized.startsWith(`${frontendLegacyPrefix}/`)
  ) {
    return true;
  }

  return frontendLegacyExactStems.has(normalized);
};

const noLegacyFrontendImports = defineRule({
  create(context) {
    const filename = context.physicalFilename;

    const check = (node) => {
      const source = nodeSource(node);

      if (!isString(source)) {
        return;
      }

      const resolved = resolveWebSource(filename, source);

      if (resolved !== null && isFrontendLegacyTarget(resolved)) {
        context.report({ messageId: "legacy", node });
      }
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
    };
  },
  meta: {
    docs: {
      description: "Reject imports of deleted legacy frontend paths.",
    },
    messages: {
      legacy:
        "Use the shared frontend layer path instead of a deleted legacy path.",
    },
    schema: [],
    type: "problem",
  },
});

const frontendRoleLayouts = {
  admin: { serverRole: "admin", shell: "admin-shell.svelte" },
  adviser: { serverRole: "adviser", shell: "adviser-shell.svelte" },
  auditor: { serverRole: null, shell: "auditor-shell.svelte" },
  "company-representative": {
    serverRole: "representative",
    shell: "employer-shell.svelte",
  },
  student: { serverRole: "student", shell: "student-shell.svelte" },
};

const frontendRoleLayoutFor = (group) => {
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

const frontendRoleGroupOf = (webPath) => {
  const match =
    /^apps\/web\/src\/routes\/\((?<group>[^)]+)\)\/(?<rest>.+)$/u.exec(webPath);

  const group = match?.groups?.group;

  const rest = match?.groups?.rest;

  if (!isString(group) || !isString(rest)) {
    return null;
  }

  return { group, rest };
};

const relativeSourcePrefixes = ["./", "../"];

const isRelativeSource = (source) =>
  relativeSourcePrefixes.some((prefix) => source.startsWith(prefix));

const isAllowedRoleLayoutTypeSource = (source, stem) => {
  if (source === "svelte") {
    return true;
  }

  if (isRelativeSource(source)) {
    return true;
  }

  return stem === "apps/web/src/lib/shell/types";
};

const roleLayoutShellOnly = defineRule({
  create(context) {
    const filename = context.physicalFilename;
    const webPath = webPathOf(filename);

    if (path.posix.basename(webPath) !== "+layout.svelte") {
      return {};
    }

    const location = frontendRoleGroupOf(webPath);

    if (location === null) {
      return {};
    }

    const layout = frontendRoleLayoutFor(location.group);

    if (layout === null) {
      return {};
    }

    const expectedShell = withoutWebExtension(
      `apps/web/src/lib/shell/${layout.shell}`
    );

    let importedShell = false;

    const check = (node) => {
      const source = nodeSource(node);

      if (!isString(source)) {
        return;
      }

      const resolved = resolveWebSource(filename, source);

      const stem = resolved === null ? null : withoutWebExtension(resolved);

      const typeOnly = isTypeOnlyNode(node);

      if (stem === expectedShell) {
        if (!typeOnly) {
          importedShell = true;
        }

        return;
      }

      if (typeOnly && isAllowedRoleLayoutTypeSource(source, stem)) {
        return;
      }

      context.report({ messageId: "layout", node });
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
      "Program:exit"(node) {
        if (!importedShell) {
          context.report({
            data: { shell: layout.shell },
            messageId: "missingShell",
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Require role layout components to wrap their role shell and nothing else.",
    },
    messages: {
      layout: "Role layout must only import its role shell and local types.",
      missingShell: "Role layout must import the {{shell}} shell.",
    },
    schema: [],
    type: "problem",
  },
});

const frontendRoleServerDirectories = new Set([
  "admin",
  "adviser",
  "representative",
  "student",
]);

const roleLayoutCrossRoleServer = defineRule({
  create(context) {
    const filename = context.physicalFilename;
    const webPath = webPathOf(filename);

    if (path.posix.basename(webPath) !== "+layout.server.ts") {
      return {};
    }

    const location = frontendRoleGroupOf(webPath);

    if (location === null) {
      return {};
    }

    const layout = frontendRoleLayoutFor(location.group);

    if (layout === null) {
      return {};
    }

    const check = (node) => {
      const source = nodeSource(node);

      if (!isString(source)) {
        return;
      }

      const resolved = resolveWebSource(filename, source);

      if (resolved === null) {
        return;
      }

      const prefix = "apps/web/src/lib/server/";

      if (!resolved.startsWith(prefix)) {
        return;
      }

      const [serverRole] = resolved.slice(prefix.length).split("/");

      if (
        !isString(serverRole) ||
        !frontendRoleServerDirectories.has(serverRole) ||
        serverRole === layout.serverRole
      ) {
        return;
      }

      context.report({ messageId: "crossRole", node });
    };

    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
    };
  },
  meta: {
    docs: {
      description:
        "Reject role layout server files importing another role's server bridge.",
    },
    messages: {
      crossRole:
        "Role layout server file must not import another role server bridge.",
    },
    schema: [],
    type: "problem",
  },
});

const prisma7ImportPrefixes = [
  "@prisma/client",
  "@prisma/adapter-pg",
  "@catalyst-v2/db/generated",
];

const prisma7QueryMethods = new Set([
  "findMany",
  "findFirst",
  "findUnique",
  "createMany",
  "updateMany",
  "deleteMany",
  "$queryRaw",
  "$executeRaw",
  "$transaction",
]);

const prisma7ErrorCodes = new Set(["P2002", "P2025", "P2021"]);

const prisma7ErrorNames = new Set(["PrismaClientKnownRequestError"]);

const isPrisma7Import = (source) =>
  prisma7ImportPrefixes.some(
    (prefix) => source === prefix || source.startsWith(`${prefix}/`)
  );

const noPrisma7 = defineRule({
  create(context) {
    const checkImport = (node) => {
      const source = node.source?.value;

      if (isString(source) && isPrisma7Import(source)) {
        context.report({ messageId: "import", node });
      }
    };

    const checkQuery = (node) => {
      const callee = node.callee ?? node.tag;

      if (
        (callee.type === "MemberExpression" ||
          callee.type === "OptionalMemberExpression") &&
        prisma7QueryMethods.has(memberPropertyName(callee))
      ) {
        context.report({ messageId: "query", node });
      }
    };

    return {
      ExportAllDeclaration: checkImport,
      ExportNamedDeclaration: checkImport,
      ImportDeclaration: checkImport,
      CallExpression: checkQuery,
      TaggedTemplateExpression: checkQuery,
      Identifier(node) {
        if (prisma7ErrorNames.has(node.name)) {
          context.report({ messageId: "errorType", node });
        }
      },
      Literal(node) {
        if (isString(node.value) && prisma7ErrorCodes.has(node.value)) {
          context.report({ messageId: "errorCode", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Reject Prisma ORM 7 imports, query calls and error codes.",
    },
    messages: {
      import:
        "Import Prisma ORM 8 through @catalyst-v2/db, not Prisma 7 packages or generated clients.",
      query:
        "Use the Prisma ORM 8 contract query API instead of Prisma 7 query methods.",
      errorCode: "Use SQLSTATE 23505 instead of Prisma 7 error codes.",
      errorType: "Prisma 7 error classes are unavailable in Prisma ORM 8.",
    },
    schema: [],
    type: "problem",
  },
});

export default definePlugin({
  meta: { name: "catalyst-architecture" },
  rules: {
    "application-no-database-access": applicationNoDatabaseAccess,
    "application-no-persistence": applicationNoPersistence,
    "exhaustive-error-mapping": exhaustiveErrorMapping,
    "frontend-layer-imports": frontendLayerImports,
    "no-legacy-frontend-imports": noLegacyFrontendImports,
    "no-prisma-7": noPrisma7,
    "persistence-no-raw-writes": persistenceNoRawWrites,
    "persistence-public-imports": persistencePublicImports,
    "role-layout-cross-role-server": roleLayoutCrossRoleServer,
    "role-layout-shell-only": roleLayoutShellOnly,
    "transaction-service-only": transactionServiceOnly,
  },
});
