import { parse } from "svelte/compiler";

/**
 * The native element rule.
 *
 * Oxlint reads only the `<script>` block of a Svelte file. This module reads the
 * markup with the Svelte compiler, so app code cannot use a native element that
 * already has a Catalyst component.
 */

export interface Rule {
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

/** Keep one element with a comment on the line above it, or on its own line. */
export const suppressionMarker = "ste-svelte-tag-ok:";

const tableReason = "from $lib/components/ui/table";

const rules: Readonly<Record<string, Rule>> = {
  button: { name: "Button", reason: "from $lib/components/ui/button" },
  caption: { name: "Table.Caption", reason: tableReason },
  dialog: { name: "Dialog", reason: "from $lib/components/ui/dialog" },
  hr: { name: "Separator", reason: "from $lib/components/ui/separator" },
  label: { name: "Label", reason: "from $lib/components/ui/label" },
  meter: { name: "Progress", reason: "from $lib/components/ui/progress" },
  optgroup: {
    name: "NativeSelect.Group",
    reason: "from $lib/components/ui/native-select",
  },
  option: {
    name: "NativeSelect.Option",
    reason: "from $lib/components/ui/native-select",
  },
  progress: { name: "Progress", reason: "from $lib/components/ui/progress" },
  select: {
    name: "NativeSelect",
    reason: "from $lib/components/ui/native-select",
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

/** The `input` rule depends on the `type` attribute. */
const inputRules: Readonly<Record<string, Rule>> = {
  checkbox: { name: "Checkbox", reason: "from $lib/components/ui/checkbox" },
  radio: { name: "RadioGroup", reason: "from $lib/components/ui/radio-group" },
  range: { name: "Slider", reason: "from $lib/components/ui/slider" },
};

const defaultInputRule: Rule = {
  name: "Input",
  reason: "from $lib/components/ui/input",
};

/** `type="hidden"` stays legal. Superforms and native form posts need it. */
const allowedInputTypes = new Set(["hidden"]);

const staticAttributeValue = (
  attributes: readonly Attributelike[],
  name: string
): string | null => {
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

/**
 * Visit every node in the Svelte AST.
 * Svelte 5.57 does not export a walker, so this walks the tree by shape.
 */
const walkNodes = (value: unknown, visit: (node: AstNode) => void): void => {
  const visited = new Set<unknown>();

  const visitValue = (candidate: unknown) => {
    if (typeof candidate !== "object" || candidate === null) {
      return;
    }

    if (visited.has(candidate)) {
      return;
    }

    visited.add(candidate);

    const node = candidate as AstNode;

    if (typeof node.type === "string") {
      visit(node);
    }

    for (const child of Object.values(candidate)) {
      if (Array.isArray(child)) {
        for (const item of child) {
          visitValue(item);
        }

        continue;
      }

      visitValue(child);
    }
  };

  visitValue(value);
};

const lineStarts = (source: string): number[] => {
  const starts = [0];

  for (const [index, character] of [...source].entries()) {
    if (character === "\n") {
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

    if (starts[middle] <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return { column: offset - starts[low] + 1, line: low + 1 };
};

const isSuppressed = (lines: readonly string[], line: number): boolean => {
  const block = `${lines[line - 2] ?? ""}\n${lines[line - 1] ?? ""}`;
  const markerIndex = block.lastIndexOf(suppressionMarker);

  if (markerIndex === -1) {
    return false;
  }

  const reason = block
    .slice(markerIndex + suppressionMarker.length)
    .split("\n")[0]
    .replace("-->", "")
    .replace("*/", "")
    .trim();

  return reason.length > 0;
};

const findRule = (
  tag: string,
  attributes: readonly Attributelike[]
): Rule | null => {
  if (tag !== "input") {
    return rules[tag] ?? null;
  }

  const type = staticAttributeValue(attributes, "type");

  if (type !== null && allowedInputTypes.has(type)) {
    return null;
  }

  return (type === null ? undefined : inputRules[type]) ?? defaultInputRule;
};

const describe = (rule: Rule, tag: string): string =>
  `Use ${rule.name} ${rule.reason} instead of <${tag}>.`;

/** Report each banned element in one Svelte file. */
export const checkSource = (source: string, file: string): Issue[] => {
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

  walkNodes(tree.html, (node) => {
    if (node.type !== "Element" || node.start === undefined) {
      return;
    }

    if (node.name === "svelte:element") {
      if (typeof node.tag === "string") {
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
  });

  return issues;
};

export const compareIssues = (left: Issue, right: Issue): number => {
  if (left.file !== right.file) {
    return left.file < right.file ? -1 : 1;
  }

  if (left.line !== right.line) {
    return left.line - right.line;
  }

  return left.column - right.column;
};

/** Count the issues of each file, so the baseline survives line moves. */
export const groupByFile = (issues: readonly Issue[]): Baseline => {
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

/** Split the issues into known baseline sites and new sites. */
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
