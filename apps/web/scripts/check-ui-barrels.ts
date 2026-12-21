import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { Result, Schema } from "effect";

type Baseline = Record<string, string[]>;

interface Issue {
  readonly column: number;
  readonly file: string;
  readonly line: number;
  readonly target: string;
}

const appRoot = path.join(import.meta.dirname, "..");
const repoRoot = path.join(appRoot, "..", "..");
const sourceRoot = path.join(appRoot, "src/lib/components/ui");
const baselinePath = path.join(import.meta.dirname, "ui-barrel-baseline.json");

const exportPattern =
  /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[A-Za-z_$][\w$]*)?|\{[^}]*\})\s+from\s*(?<quote>["'])(?<target>\.[^"']+)\k<quote>/gu;

const baselineSchema = Schema.Record(
  Schema.String,
  Schema.Array(Schema.String)
);

const isBaseline = (value: unknown): value is Baseline =>
  Result.isSuccess(Schema.decodeUnknownResult(baselineSchema)(value));

const listBarrels = () =>
  existsSync(sourceRoot)
    ? readdirSync(sourceRoot, { recursive: true })
        .map((entry) => path.join(sourceRoot, String(entry)))
        .filter((file) => path.basename(file) === "index.ts")
        .toSorted()
    : [];

const relativePath = (file: string) =>
  path.relative(repoRoot, file).split(path.sep).join("/");

const isFile = (candidate: string) =>
  existsSync(candidate) && statSync(candidate).isFile();

const isResolved = (barrel: string, target: string) => {
  const base = path.resolve(path.dirname(barrel), target);
  const candidates = [base, `${base}.ts`, `${base}.svelte`];

  if (base.endsWith(".js")) {
    candidates.push(`${base.slice(0, -".js".length)}.ts`);
  }

  return candidates.some(isFile);
};

const toPosition = (source: string, offset: number) => {
  const lines = source.slice(0, offset).split("\n");

  return { column: (lines.at(-1)?.length ?? 0) + 1, line: lines.length };
};

const findIssues = (file: string) => {
  const source = readFileSync(file, "utf-8");
  const issues: Issue[] = [];
  const relativeFile = relativePath(file);

  for (const match of source.matchAll(exportPattern)) {
    const { quote, target } = match.groups ?? {};
    const offset = match.index;

    if (
      quote === undefined ||
      target === undefined ||
      offset === undefined ||
      isResolved(file, target)
    ) {
      continue;
    }

    const quotedTarget = `${quote}${target}${quote}`;
    const targetIndex = offset + match[0].lastIndexOf(quotedTarget) + 1;
    const { column, line } = toPosition(source, targetIndex);

    issues.push({ column, file: relativeFile, line, target });
  }

  return issues;
};

const compareIssues = (left: Issue, right: Issue) => {
  if (left.file !== right.file) {
    return left.file < right.file ? -1 : 1;
  }

  if (left.line !== right.line) {
    return left.line - right.line;
  }

  if (left.column !== right.column) {
    return left.column - right.column;
  }

  if (left.target === right.target) {
    return 0;
  }

  return left.target < right.target ? -1 : 1;
};

const groupIssues = (issues: readonly Issue[]) => {
  const grouped: Baseline = {};

  for (const issue of issues) {
    const targets = grouped[issue.file] ?? [];

    targets.push(issue.target);
    grouped[issue.file] = targets;
  }

  const sorted: Baseline = {};

  for (const file of Object.keys(grouped).toSorted()) {
    sorted[file] = (grouped[file] ?? []).toSorted();
  }

  return sorted;
};

const readBaseline = () => {
  const parsed: unknown = JSON.parse(readFileSync(baselinePath, "utf-8"));

  if (!isBaseline(parsed)) {
    throw new Error("The UI barrel baseline must map files to target lists.");
  }

  return parsed;
};

const splitByBaseline = (issues: readonly Issue[], baseline: Baseline) => {
  const allowed = new Map<string, string[]>(
    Object.entries(baseline).map(([file, targets]) => [file, [...targets]])
  );

  const newIssues: Issue[] = [];
  let known = 0;

  for (const issue of issues) {
    const targets = allowed.get(issue.file);
    const index = targets?.indexOf(issue.target) ?? -1;

    if (targets !== undefined && index >= 0) {
      targets.splice(index, 1);
      known += 1;

      continue;
    }

    newIssues.push(issue);
  }

  const stale = [...allowed].flatMap(([file, targets]) =>
    targets.map((target) => `${file}: "${target}"`)
  );

  return { known, newIssues, stale: stale.toSorted() };
};

const main = () => {
  const writeBaseline = process.argv.includes("--write");
  const files = listBarrels();
  const issues = files.flatMap(findIssues).toSorted(compareIssues);

  if (writeBaseline) {
    writeFileSync(
      baselinePath,
      `${JSON.stringify(groupIssues(issues), null, 2)}\n`
    );
    console.log(
      `ui-barrels: baseline written with ${issues.length} unresolved targets in ${files.length} files.`
    );

    return;
  }

  const { known, newIssues, stale } = splitByBaseline(issues, readBaseline());

  for (const issue of newIssues) {
    console.log(
      `${issue.file}:${issue.line}:${issue.column}: error ui-barrels(ui-unresolved-export): unresolved re-export target "${issue.target}"`
    );
  }

  if (stale.length > 0) {
    for (const entry of stale) {
      console.log(`ui-barrels: stale baseline entry ${entry}`);
    }

    console.log(
      `ui-barrels: ${stale.length} baseline entries are gone. Run "bun apps/web/scripts/check-ui-barrels.ts --write" to trim the baseline.`
    );
  }

  if (newIssues.length === 0) {
    console.log(
      `ui-barrels: ${known} known targets, 0 new. ${files.length} files checked.`
    );

    return;
  }

  const newFiles = new Set(newIssues.map((issue) => issue.file)).size;

  console.log(
    `ui-barrels: ${newIssues.length} new unresolved targets in ${newFiles} files.`
  );
  process.exit(1);
};

main();
