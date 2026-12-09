import { parse } from "svelte/compiler";

interface Rule {
  readonly name: string;
  readonly reason: string;
}

export type Baseline = Record<string, string[]>;

export interface Issue {
  readonly column: number;
  readonly file: string;
  readonly line: number;
  readonly message: string;
  readonly rule: string;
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

interface Attributelike {
  readonly name?: string;
  readonly type?: string;
  readonly value?: unknown;
}

interface AstNode {
  readonly type: string;
  readonly start?: number;
  readonly name?: string;
  readonly attributes?: readonly Attributelike[];
  readonly tag?: string | { readonly type: string; readonly name?: string };
}

const isAstValue = (value: unknown): value is AstValue =>
  value === null ||
  value === undefined ||
  typeof value === "boolean" ||
  typeof value === "number" ||
  typeof value === "string" ||
  (typeof value === "object" && value !== null);

const isAstValueObject = (value: AstValue): value is AstObject =>
  typeof value === "object" && value !== null;

const isString = (value: unknown): value is string => typeof value === "string";

const isAstValueList = (value: AstValue): value is readonly AstValue[] =>
  Array.isArray(value);

const isAstNode = (value: AstObject): value is AstNode & AstObject =>
  "type" in value && isString(value["type"]);

export const suppressionMarker = "ste-svelte-tag-ok:";

const tableReason = "from $lib/components/ui/table";

const rules = {
  button: { name: "Button", reason: "from $lib/components/ui/button" },
  caption: { name: "Table.Caption", reason: tableReason },
  dialog: { name: "Dialog", reason: "from $lib/components/ui/dialog" },
  hr: { name: "Separator", reason: "from $lib/components/ui/separator" },
  label: { name: "Label", reason: "from $lib/components/ui/label" },
  meter: { name: "Progress", reason: "from $lib/components/ui/progress" },
  optgroup: {
    name: "Select.Group",
    reason: "from $lib/components/ui/select",
  },
  option: {
    name: "Select.Item",
    reason: "from $lib/components/ui/select",
  },
  progress: { name: "Progress", reason: "from $lib/components/ui/progress" },
  select: {
    name: "Select.Root",
    reason: "from $lib/components/ui/select",
  },
  table: { name: "Table.Root", reason: tableReason },
  tbody: { name: "Table.Body", reason: tableReason },
  td: { name: "Table.Cell", reason: tableReason },
  textarea: { name: "Textarea", reason: "from $lib/components/ui/textarea" },
  tfoot: { name: "Table.Footer", reason: tableReason },
  th: { name: "Table.Head", reason: tableReason },
  thead: { name: "Table.Header", reason: tableReason },
  tr: { name: "Table.Row", reason: tableReason },
};

const inputRules = {
  checkbox: { name: "Checkbox", reason: "from $lib/components/ui/checkbox" },
  radio: { name: "RadioGroup", reason: "from $lib/components/ui/radio-group" },
  range: { name: "Slider", reason: "from $lib/components/ui/slider" },
};

const defaultInputRule: Rule = {
  name: "Input",
  reason: "from $lib/components/ui/input",
};

const isRuleTag = (tag: string): tag is keyof typeof rules => tag in rules;

const isInputType = (type: string): type is keyof typeof inputRules =>
  type in inputRules;

const allowedInputTypes = new Set(["hidden"]);

const staticAttributeValue = (
  attributes: readonly Attributelike[],
  name: string
) => {
  const attribute = attributes.find(
    (candidate) => candidate.type === "Attribute" && candidate.name === name
  );

  if (attribute === undefined || !Array.isArray(attribute.value)) {
    return null;
  }

  if (attribute.value.some((part: { type?: string }) => part.type !== "Text")) {
    return null;
  }

  return attribute.value
    .map((part: { data?: string }) => part.data ?? "")
    .join("");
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

const walkNodes = (value: AstValue, visit: (node: AstNode) => void) => {
  const visited = new Set<AstObject>();

  const visitValue = (candidate: AstValue) => {
    if (!isAstValueObject(candidate)) {
      return;
    }

    if (visited.has(candidate)) {
      return;
    }

    visited.add(candidate);

    if (isAstNode(candidate)) {
      visit(candidate);
    }

    visitChildren(candidate, visitValue);
  };

  visitValue(value);
};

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
  const markerIndex = block.lastIndexOf(suppressionMarker);

  if (markerIndex === -1) {
    return false;
  }

  const firstLine =
    block.slice(markerIndex + suppressionMarker.length).split("\n")[0] ?? "";

  const reason = firstLine.replace("-->", "").replace("*/", "").trim();

  return reason.length > 0;
};

const findRule = (tag: string, attributes: readonly Attributelike[]) => {
  if (tag !== "input") {
    return isRuleTag(tag) ? rules[tag] : null;
  }

  const type = staticAttributeValue(attributes, "type");

  if (type !== null && allowedInputTypes.has(type)) {
    return null;
  }

  return (
    (type !== null && isInputType(type) ? inputRules[type] : undefined) ??
    defaultInputRule
  );
};

const describe = (rule: Rule, tag: string) =>
  `Use ${rule.name} ${rule.reason} instead of <${tag}>.`;

type ReportIssue = (offset: number, message: string, rule: string) => void;

const inspectElement = (node: AstNode, report: ReportIssue) => {
  if (node.type !== "Element" || node.start === undefined) {
    return;
  }

  if (node.name === "svelte:element") {
    if (isString(node.tag)) {
      const rule = findRule(node.tag, node.attributes ?? []);

      if (rule !== null) {
        report(
          node.start,
          `Do not use <svelte:element this="${node.tag}">. ${describe(rule, node.tag)}`,
          node.tag
        );
      }

      return;
    }

    report(
      node.start,
      "Do not use svelte:element. Use a Catalyst component.",
      "svelte:element"
    );

    return;
  }

  if (node.name === undefined) {
    return;
  }

  const rule = findRule(node.name, node.attributes ?? []);

  if (rule !== null) {
    report(node.start, describe(rule, node.name), node.name);
  }
};

export const checkSource = (source: string, file: string) => {
  const starts = lineStarts(source);
  const lines = source.split("\n");
  const issues: Issue[] = [];

  const report = (offset: number, message: string, rule: string) => {
    const { column, line } = toPosition(starts, offset);

    if (!isSuppressed(lines, line)) {
      issues.push({ column, file, line, message, rule });
    }
  };

  let tree: { html?: unknown };

  try {
    tree = parse(source, { filename: file });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return [
      {
        column: 1,
        file,
        line: 1,
        message: `The Svelte parser failed. ${message}`,
        rule: "svelte-parse-error",
      },
    ];
  }

  if (isAstValue(tree.html)) {
    walkNodes(tree.html, (node) => {
      inspectElement(node, report);
    });
  }

  return issues;
};

export const compareIssues = (left: Issue, right: Issue) => {
  if (left.file !== right.file) {
    return left.file < right.file ? -1 : 1;
  }

  if (left.line !== right.line) {
    return left.line - right.line;
  }

  return left.column - right.column;
};

export const groupByFile = (issues: readonly Issue[]) => {
  const grouped: Baseline = {};

  for (const issue of issues) {
    const keys = grouped[issue.file] ?? [];

    keys.push(issue.rule);
    grouped[issue.file] = keys;
  }

  for (const keys of Object.values(grouped)) {
    keys.sort();
  }

  return grouped;
};

export const splitByBaseline = (
  issues: readonly Issue[],
  baseline: Baseline
) => {
  const allowed = new Map<string, string[]>(
    Object.entries(baseline).map(([file, keys]) => [file, [...keys]])
  );

  const newIssues: Issue[] = [];
  let known = 0;

  for (const issue of issues) {
    const keys = allowed.get(issue.file);
    const index = keys?.indexOf(issue.rule) ?? -1;

    if (keys !== undefined && index >= 0) {
      keys.splice(index, 1);
      known += 1;

      continue;
    }

    newIssues.push(issue);
  }

  const stale = [...allowed.values()].reduce(
    (total, keys) => total + keys.length,
    0
  );

  return { known, newIssues, stale };
};
