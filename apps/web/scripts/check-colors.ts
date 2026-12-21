import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "svelte/compiler";

const appRoot = path.join(import.meta.dirname, "..");
const repoRoot = path.join(appRoot, "..", "..");
const sourceRoot = path.join(appRoot, "src");

const excludedSegments = [
  "/lib/components/ui/",
  "/features/design-system/",
  "/routes/design-system/",
  "/test/",
  "/email-templates",
  "/highlighter",
  "/use-highlighted-code",
];

const suppressedMarker = "ste-color-ok:";

const patterns = [
  /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret|placeholder|inset-ring)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d{1,3})?\b/gu,
  /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black)(?:\/\d{1,3})?\b/gu,
  /\[[^\]]*(?:#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\()[^\]]*\]/gu,
  /(?<![\w/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-fA-F-])/gu,
  /\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]*\)/gu,
];

interface Issue {
  column: number;
  file: string;
  line: number;
  text: string;
}

type AstValue =
  | AstObject
  | readonly AstValue[]
  | boolean
  | number
  | string
  | null
  | undefined;

interface AstObject {
  readonly [key: string]: AstValue;
}

interface AttrPart {
  data?: string;
  end?: number;
  start?: number;
  type?: string;
}

interface AstNode {
  attributes?: AstValue;
  data?: string;
  end?: number;
  name?: string;
  start?: number;
  type?: string;
}

const isAstValue = (value: unknown): value is AstValue =>
  typeof value === "object" &&
  value !== null &&
  !(value instanceof Date) &&
  !(value instanceof RegExp);

const isAstValueObject = (value: AstValue): value is AstObject =>
  typeof value === "object" && value !== null;

const isString = (value: unknown): value is string => typeof value === "string";

const isAstValueList = (value: AstValue): value is readonly AstValue[] =>
  Array.isArray(value);

const isAstNode = (value: AstObject): value is AstNode & AstObject =>
  "type" in value && isString(value["type"]);

const lineStarts = (source: string) => {
  const starts = [0];

  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\n") {
      starts.push(index + 1);
    }
  }

  return starts;
};

const toPosition = (starts: readonly number[], offset: number) => {
  let low = 0;
  let high = starts.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if ((starts[middle] ?? 0) <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return { column: offset - (starts[low] ?? 0) + 1, line: low + 1 };
};

const isSuppressed = (lines: readonly string[], line: number) => {
  const block = `${lines[line - 2] ?? ""}\n${lines[line - 1] ?? ""}`;
  const markerIndex = block.lastIndexOf(suppressedMarker);

  if (markerIndex === -1) {
    return false;
  }

  const firstLine =
    block.slice(markerIndex + suppressedMarker.length).split("\n")[0] ?? "";

  const reason = firstLine.replace("-->", "").replace("*/", "").trim();

  return reason.length > 0;
};

interface ScanContext {
  file: string;
  issues: Issue[];
  lines: readonly string[];
  source: string;
  starts: readonly number[];
}

const scanText = (context: ScanContext, text: string, baseOffset: number) => {
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const offset = baseOffset + (match.index ?? 0);
      const { column, line } = toPosition(context.starts, offset);

      if (!isSuppressed(context.lines, line)) {
        context.issues.push({
          column,
          file: context.file,
          line,
          text: match[0],
        });
      }
    }
  }
};

const scanPart = (context: ScanContext, part: AstValue) => {
  if (!isAstValueObject(part)) {
    return;
  }

  const typed: AttrPart = part;

  if (
    typed.type === "Text" &&
    typed.data !== undefined &&
    typed.start !== undefined
  ) {
    scanText(context, typed.data, typed.start);
  }

  if (
    typed.type === "MustacheTag" &&
    typed.start !== undefined &&
    typed.end !== undefined
  ) {
    scanText(
      context,
      context.source.slice(typed.start, typed.end),
      typed.start
    );
  }
};

const scanAttribute = (context: ScanContext, attribute: AstValue) => {
  if (!isAstValueObject(attribute)) {
    return;
  }

  const { name, value } = attribute;

  if ((name !== "class" && name !== "style") || !isAstValueList(value)) {
    return;
  }

  for (const part of value) {
    scanPart(context, part);
  }
};

const scanAttributes = (context: ScanContext, attributes: AstValue) => {
  if (!isAstValueList(attributes)) {
    return;
  }

  for (const attribute of attributes) {
    scanAttribute(context, attribute);
  }
};

const visitChildren = (
  candidate: AstObject,
  visitChild: (child: AstObject) => void
) => {
  for (const child of Object.values(candidate)) {
    if (isAstValueList(child)) {
      for (const item of child) {
        if (isAstValueObject(item)) {
          visitChild(item);
        }
      }

      continue;
    }

    if (isAstValueObject(child)) {
      visitChild(child);
    }
  }
};

const elementTypes = new Set([
  "Element",
  "RegularComponent",
  "InlineComponent",
]);

const scanNode = (context: ScanContext, node: AstNode, inStyle: boolean) => {
  if (node.type !== undefined && elementTypes.has(node.type)) {
    const { attributes } = node;

    scanAttributes(context, attributes);
  }

  if (
    inStyle &&
    node.type === "Text" &&
    node.data !== undefined &&
    node.start !== undefined
  ) {
    scanText(context, node.data, node.start);
  }
};

const walkNodes = (value: AstValue, context: ScanContext, inStyle: boolean) => {
  const visited = new Set<AstObject>();

  const visitValue = (candidate: AstValue, insideStyle: boolean) => {
    if (!isAstValueObject(candidate)) {
      return;
    }

    if (visited.has(candidate)) {
      return;
    }

    visited.add(candidate);
    const nextInStyle = insideStyle;

    if (isAstNode(candidate)) {
      scanNode(context, candidate, nextInStyle);
    }

    visitChildren(candidate, (child) => {
      visitValue(child, nextInStyle || candidate["type"] === "StyleElement");
    });
  };

  visitValue(value, inStyle);
};

const listSvelteFiles = (directory: string) => {
  const files: string[] = readdirSync(directory, { recursive: true })
    .map((entry) => path.join(directory, String(entry)))
    .filter((file) => file.endsWith(".svelte"))
    .filter(
      (file) =>
        !excludedSegments.some((segment) =>
          file.replaceAll("\\", "/").includes(segment)
        )
    )
    .toSorted((left, right) => left.localeCompare(right));

  return files;
};

const checkFile = (file: string, issues: Issue[]) => {
  const source = readFileSync(file, "utf-8");
  const relative = path.relative(repoRoot, file);

  let tree: { html?: unknown };

  try {
    tree = parse(source, { filename: relative });
  } catch {
    return;
  }

  if (isAstValue(tree.html)) {
    const context: ScanContext = {
      file: relative,
      issues,
      lines: source.split("\n"),
      source,
      starts: lineStarts(source),
    };

    walkNodes(tree.html, context, false);
  }
};

const compareIssues = (left: Issue, right: Issue) => {
  if (left.file !== right.file) {
    return left.file < right.file ? -1 : 1;
  }

  if (left.line !== right.line) {
    return left.line - right.line;
  }

  return left.column - right.column;
};

const main = () => {
  const issues: Issue[] = [];

  for (const file of listSvelteFiles(sourceRoot)) {
    checkFile(file, issues);
  }

  issues.sort(compareIssues);

  for (const issue of issues) {
    console.log(
      `${issue.file}:${issue.line}:${issue.column}: error catalyst-colors: Hardcoded color \`${issue.text}\`. Use a global token from src/app.css.`
    );
  }

  if (issues.length === 0) {
    console.log("hardcoded-colors: 0 sites.");

    return;
  }

  console.log(`hardcoded-colors: ${issues.length} hardcoded colors.`);
  process.exit(1);
};

main();
