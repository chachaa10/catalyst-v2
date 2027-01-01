import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { parseSync } from "oxc-parser";
import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const normalize = (value) => value.replaceAll("\\", "/");

const normalizeTypeText = (value) => value.replaceAll(/\s+/gu, " ").trim();

const isNil = (value) => value === null || value === undefined;

const memberSignature = (key, optional, readonly, type) =>
  `${readonly ? "readonly " : ""}${key}${optional ? "?" : ""}: ${normalizeTypeText(type)}`;

const keyOf = (node) => {
  if (node.type === "Identifier") {
    return node.name;
  }

  if (node.type === "Literal") {
    return String(node.value);
  }

  return null;
};

const canonicalSignature = (parts) =>
  parts.length >= 2 ? parts.toSorted().join("\n") : null;

const memberParts = (members, getText) => {
  const parts = [];

  for (const member of members) {
    if (member.type !== "TSPropertySignature" || member.computed) {
      return null;
    }

    const key = keyOf(member.key);
    const annotation = member.typeAnnotation?.typeAnnotation;

    if (key === null || isNil(annotation)) {
      return null;
    }

    parts.push(
      memberSignature(
        key,
        member.optional === true,
        member.readonly === true,
        getText(annotation)
      )
    );
  }

  return parts;
};

const signatureOfMembers = (members, getText) => {
  const parts = memberParts(members, getText);

  return parts === null ? null : canonicalSignature(parts);
};

const isExcluded = (filename) =>
  ["/generated/", "/test/", ".test.", ".spec."].some((segment) =>
    filename.includes(segment)
  );

const coreTargetOf = (filename, source) => {
  if (source.startsWith("@catalyst-v2/core/")) {
    const rest = source.slice("@catalyst-v2/core/".length);

    if (/^[a-z-]+$/u.test(rest)) {
      return `/packages/core/src/modules/${rest}/${rest}.public.ts`;
    }

    if (rest.includes("/")) {
      return `/packages/core/src/${rest}.ts`;
    }
  }

  if (source.startsWith("@core/")) {
    return `/packages/core/src/${source.slice("@core/".length)}.ts`;
  }

  if (source.startsWith("@type-usage-fixture/")) {
    return `/oxlint/plugins/fixtures/${source.slice("@type-usage-fixture/".length)}.ts`;
  }

  if (source.startsWith(".")) {
    const resolved = path.posix.normalize(
      path.posix.join(path.posix.dirname(filename), source)
    );

    if (resolved.startsWith("/packages/core/src/")) {
      return resolved.endsWith(".ts") ? resolved : `${resolved}.ts`;
    }
  }

  return null;
};

const resolveCorePath = (file, filename) => {
  if (!file.startsWith("/packages/") && !file.startsWith("/oxlint/")) {
    return file;
  }

  const marker = "/apps/web/src/";

  const index = filename.indexOf(marker);

  const fromFilename =
    index === -1
      ? path.join(process.cwd(), file.slice(1))
      : filename.slice(0, index) + file;

  if (existsSync(fromFilename)) {
    return fromFilename;
  }

  const fromCwd = path.join(process.cwd(), file.slice(1));

  return existsSync(fromCwd) ? fromCwd : fromFilename;
};

const fileCache = new Map();

const recordDeclaration = (node, getText, entry) => {
  if (node.typeParameters?.params?.length > 0) {
    return;
  }

  if (node.type === "TSInterfaceDeclaration") {
    const parts = memberParts(node.body.body, getText);

    if (parts !== null) {
      entry.declarations.set(node.id.name, parts);

      const bases = node.extends
        ?.map((item) =>
          item.expression.type === "Identifier" ? item.expression.name : null
        )
        .filter((name) => name !== null);

      if (bases !== undefined && bases.length > 0) {
        entry.extends.set(node.id.name, bases);
      }
    }

    return;
  }

  const rhs = node.typeAnnotation;

  if (rhs.type === "TSTypeLiteral") {
    const parts = memberParts(rhs.members, getText);

    if (parts !== null) {
      entry.declarations.set(node.id.name, parts);
    }

    return;
  }

  if (
    rhs.type === "TSTypeReference" &&
    rhs.typeName.type === "Identifier" &&
    !(rhs.typeParameters?.params?.length > 0)
  ) {
    entry.aliases.set(node.id.name, rhs.typeName.name);
  }
};

const recordNamedReexports = (statement, file, entry) => {
  if (isNil(statement.source)) {
    return;
  }

  const resolved = coreTargetOf(file, statement.source.value);

  if (resolved === null) {
    return;
  }

  for (const specifier of statement.specifiers) {
    if (specifier.type !== "ExportSpecifier") {
      continue;
    }

    entry.reexports.set(specifier.exported.name, {
      file: resolved,
      name: specifier.local.name,
    });
  }
};

const recordStatement = (statement, file, getText, entry) => {
  if (statement.type === "ExportAllDeclaration") {
    const resolved = coreTargetOf(file, statement.source.value);

    if (resolved !== null) {
      entry.stars.push(resolved);
    }

    return;
  }

  if (statement.type !== "ExportNamedDeclaration") {
    return;
  }

  if (statement.declaration !== null) {
    const { declaration } = statement;

    if (
      declaration.type === "TSInterfaceDeclaration" ||
      declaration.type === "TSTypeAliasDeclaration"
    ) {
      recordDeclaration(declaration, getText, entry);
    }

    return;
  }

  recordNamedReexports(statement, file, entry);
};

const emptyCoreEntry = () => ({
  aliases: new Map(),
  declarations: new Map(),
  extends: new Map(),
  reexports: new Map(),
  stars: [],
});

const contentKey = (text) => {
  let hash = 0;

  for (let index = 0; index < text.length; index += 1) {
    hash = Math.trunc(Math.imul(hash, 31) + text.codePointAt(index));
  }

  return `${text.length}:${hash}`;
};

const parseCoreFile = (file, origin) => {
  const target = resolveCorePath(file, origin);

  if (!existsSync(target)) {
    return emptyCoreEntry();
  }

  const source = readFileSync(target, "utf-8");
  const key = contentKey(source);
  const cached = fileCache.get(target);

  if (cached !== undefined && cached.key === key) {
    return cached.entry;
  }

  const entry = emptyCoreEntry();

  fileCache.set(target, { entry, key });
  const getText = (node) => source.slice(node.start, node.end);
  const parsed = parseSync(target, source, {});

  for (const statement of parsed.program.body) {
    recordStatement(statement, file, getText, entry);
  }

  return entry;
};

const partKey = (part) => {
  const colon = part.indexOf(": ");

  return colon === -1
    ? part
    : part
        .slice(0, colon)
        .replace(/^readonly /u, "")
        .replace(/\?$/u, "");
};

const mergeInheritedParts = (own, bases) => {
  const merged = new Map();

  for (const base of bases) {
    for (const part of base.split("\n")) {
      merged.set(partKey(part), part);
    }
  }

  for (const part of own) {
    merged.set(partKey(part), part);
  }

  return canonicalSignature([...merged.values()]);
};

const coreSignature = (file, name, origin, seen, depth) => {
  if (depth > 6 || seen.has(`${file}:${name}`)) {
    return null;
  }

  seen.add(`${file}:${name}`);
  const entry = parseCoreFile(file, origin);
  const own = entry.declarations.get(name);
  const bases = entry.extends.get(name);

  if (own !== undefined && (bases === undefined || bases.length === 0)) {
    return canonicalSignature(own);
  }

  const alias = entry.aliases.get(name);

  if (alias !== undefined) {
    return coreSignature(file, alias, origin, seen, depth + 1);
  }

  const reexport = entry.reexports.get(name);

  if (reexport !== undefined) {
    return coreSignature(reexport.file, reexport.name, origin, seen, depth + 1);
  }

  for (const star of entry.stars) {
    const found = coreSignature(star, name, origin, seen, depth + 1);

    if (found !== null) {
      return found;
    }
  }

  if (own !== undefined && bases !== undefined) {
    const baseSignatures = bases
      .map((base) => coreSignature(file, base, origin, seen, depth + 1))
      .filter((signature) => signature !== null);

    if (baseSignatures.length > 0) {
      return mergeInheritedParts(own, baseSignatures);
    }
  }

  return null;
};

const isAliasBody = (node) =>
  node.parent.type === "TSTypeAliasDeclaration" ||
  node.parent.type === "TSInterfaceDeclaration";

const declarationMembers = (node) => {
  if (node.type === "TSInterfaceDeclaration") {
    return node.body.body;
  }

  if (node.typeAnnotation.type === "TSTypeLiteral") {
    return node.typeAnnotation.members;
  }

  return [];
};

const noDuplicateTypeDeclaration = defineRule({
  create(context) {
    const filename = normalize(context.physicalFilename);

    if (isExcluded(filename)) {
      return {};
    }

    const getText = (value) => context.sourceCode.getText(value);
    const recorded = new Map();

    const checkDeclaration = (node) => {
      if (node.typeParameters?.params?.length > 0) {
        return;
      }

      if (node.type === "TSInterfaceDeclaration" && node.extends?.length > 0) {
        return;
      }

      const signature = signatureOfMembers(declarationMembers(node), getText);

      if (signature === null) {
        return;
      }

      const existing = recorded.get(signature);

      if (existing !== undefined) {
        context.report({
          messageId: "duplicate",
          data: { name: node.id.name, existing },
          node,
        });

        return;
      }

      recorded.set(signature, node.id.name);
    };

    const checkInline = (node) => {
      if (isAliasBody(node)) {
        return;
      }

      const signature = signatureOfMembers(node.members, getText);
      const existing = recorded.get(signature);

      if (existing !== undefined) {
        context.report({
          messageId: "inline",
          data: { existing },
          node,
        });
      }
    };

    return {
      TSTypeAliasDeclaration: checkDeclaration,
      TSInterfaceDeclaration: checkDeclaration,
      TSTypeLiteral: checkInline,
    };
  },
  meta: {
    docs: {
      description:
        "Reject duplicate type shapes when an existing type can be reused or derived.",
    },
    messages: {
      duplicate:
        "Type `{{name}}` repeats the shape of `{{existing}}`. Reuse it or derive with Pick, Omit, or an alias.",
      inline:
        "This inline object type repeats the shape of `{{existing}}`. Use `{{existing}}` instead.",
    },
    schema: [],
    type: "problem",
  },
});

const reportCoreDerivation = (
  context,
  node,
  signature,
  coreTypes,
  name,
  messageId = "derive"
) => {
  for (const [core, expected] of coreTypes) {
    if (expected === signature) {
      context.report({
        messageId,
        data: { name, core },
        node,
      });

      return;
    }
  }
};

const deriveCoreTypes = defineRule({
  create(context) {
    const filename = normalize(context.physicalFilename);

    if (!filename.includes("/apps/web/src/") || isExcluded(filename)) {
      return {};
    }

    const getText = (value) => context.sourceCode.getText(value);
    const coreTypes = new Map();

    return {
      ImportDeclaration(node) {
        const target = coreTargetOf(filename, node.source.value);

        if (target === null) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportSpecifier") {
            continue;
          }

          const name =
            specifier.imported.type === "Identifier"
              ? specifier.imported.name
              : specifier.imported.value;

          const signature = coreSignature(target, name, filename, new Set(), 0);

          if (signature !== null) {
            coreTypes.set(specifier.local.name, signature);
          }
        }
      },
      TSTypeLiteral(node) {
        if (isAliasBody(node)) {
          return;
        }

        const signature = signatureOfMembers(node.members, getText);

        if (signature === null) {
          return;
        }

        reportCoreDerivation(
          context,
          node,
          signature,
          coreTypes,
          "This inline object type",
          "deriveInline"
        );
      },
      TSTypeAliasDeclaration(node) {
        if (
          node.typeParameters?.params?.length > 0 ||
          node.typeAnnotation.type !== "TSTypeLiteral"
        ) {
          return;
        }

        const signature = signatureOfMembers(
          node.typeAnnotation.members,
          getText
        );

        if (signature !== null) {
          reportCoreDerivation(
            context,
            node,
            signature,
            coreTypes,
            node.id.name
          );
        }
      },
      TSInterfaceDeclaration(node) {
        if (
          node.typeParameters?.params?.length > 0 ||
          node.extends?.length > 0
        ) {
          return;
        }

        const signature = signatureOfMembers(node.body.body, getText);

        if (signature !== null) {
          reportCoreDerivation(
            context,
            node,
            signature,
            coreTypes,
            node.id.name
          );
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Require web types to re-export or derive from imported core public types.",
    },
    messages: {
      derive:
        "Type `{{name}}` repeats the shape of imported core type `{{core}}`. Re-export `{{core}}` or derive from it with Pick, Omit, or an alias.",
      deriveInline:
        "This inline object type repeats the shape of imported core type `{{core}}`. Use `{{core}}` or derive from it with Pick, Omit, or an alias.",
    },
    schema: [],
    type: "problem",
  },
});

const primitiveKeyword = {
  TSStringKeyword: "string",
  TSNumberKeyword: "number",
  TSBooleanKeyword: "boolean",
  TSBigIntKeyword: "bigint",
};

const numericPattern = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu;

const literalKind = (node) => {
  if (node.type !== "Literal") {
    return null;
  }

  if (node.value === true || node.value === false) {
    return "boolean";
  }

  if (node.value === null || node.regex !== undefined) {
    return null;
  }

  if (node.bigint !== undefined) {
    return "bigint";
  }

  const raw = node.raw ?? "";

  if (raw.startsWith("'") || raw.startsWith('"')) {
    return "string";
  }

  const text = raw === "" ? String(node.value) : raw;

  if (numericPattern.test(text)) {
    return "number";
  }

  if (raw !== "") {
    return null;
  }

  return "string";
};

const inferredKind = (node) =>
  literalKind(node) ?? (node.type === "TemplateLiteral" ? "string" : null);

const annotationMembers = (annotation) => {
  if (annotation.type !== "TSTypeLiteral") {
    return null;
  }

  const fields = new Map();

  for (const member of annotation.members) {
    if (
      member.type !== "TSPropertySignature" ||
      member.computed ||
      member.optional === true ||
      member.readonly === true
    ) {
      return null;
    }

    const key = keyOf(member.key);
    const type = primitiveKeyword[member.typeAnnotation?.typeAnnotation?.type];

    if (key === null || type === undefined) {
      return null;
    }

    fields.set(key, type);
  }

  return fields;
};

const objectInitMatches = (init, fields) => {
  if (
    init.type !== "ObjectExpression" ||
    init.properties.length !== fields.size
  ) {
    return false;
  }

  for (const property of init.properties) {
    if (
      property.type !== "Property" ||
      property.computed ||
      property.kind !== "init"
    ) {
      return false;
    }

    const key = keyOf(property.key);
    const expected = fields.get(key);

    if (expected === undefined || inferredKind(property.value) !== expected) {
      return false;
    }
  }

  return true;
};

const annotationMatches = (annotation, init) => {
  if (
    annotation.type === "TSArrayType" &&
    init.type === "ArrayExpression" &&
    init.elements.length > 0
  ) {
    const expected = primitiveKeyword[annotation.elementType.type];

    if (expected === undefined) {
      return false;
    }

    return init.elements.every(
      (element) => element !== null && inferredKind(element) === expected
    );
  }

  const fields = annotationMembers(annotation);

  return fields !== null && fields.size > 0 && objectInitMatches(init, fields);
};

const preferInferredVariableType = defineRule({
  create(context) {
    const filename = normalize(context.physicalFilename);

    if (isExcluded(filename)) {
      return {};
    }

    const exportedNames = new Set();

    return {
      Program(node) {
        for (const statement of node.body) {
          if (statement.type !== "ExportNamedDeclaration") {
            continue;
          }

          for (const specifier of statement.specifiers) {
            if (specifier.type === "ExportSpecifier") {
              exportedNames.add(specifier.local.name);
            }
          }
        }
      },
      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && exportedNames.has(node.id.name)) {
          return;
        }

        const annotation =
          node.id.type === "Identifier" ? node.id.typeAnnotation : null;

        const declaration = node.parent;

        if (
          annotation === null ||
          isNil(node.init) ||
          declaration?.declare === true ||
          declaration?.parent?.type === "ExportNamedDeclaration"
        ) {
          return;
        }

        if (annotationMatches(annotation.typeAnnotation, node.init)) {
          context.report({
            fix: (fixer) =>
              fixer.removeRange([
                node.id.range[0] + node.id.name.length,
                annotation.range[1],
              ]),
            messageId: "redundant",
            node: annotation,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Reject explicit variable type annotations that TypeScript infers safely.",
    },
    fixable: "code",
    messages: {
      redundant:
        "Remove this explicit type annotation. TypeScript infers it from the initializer.",
    },
    schema: [],
    type: "suggestion",
  },
});

export default definePlugin({
  meta: { name: "catalyst-type-usage" },
  rules: {
    "derive-core-types": deriveCoreTypes,
    "no-duplicate-type-shape": noDuplicateTypeDeclaration,
    "prefer-inferred-variable-type": preferInferredVariableType,
  },
});
