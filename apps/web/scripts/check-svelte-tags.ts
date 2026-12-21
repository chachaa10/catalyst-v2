import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { Result, Schema } from "effect";

import {
  checkSource,
  compareIssues,
  groupByFile,
  splitByBaseline,
  suppressionMarker,
} from "./svelte-tags";
import type { Baseline } from "./svelte-tags";

const appRoot = path.join(import.meta.dirname, "..");
const repoRoot = path.join(appRoot, "..", "..");
const sourceRoot = path.join(appRoot, "src");

const baselinePath = path.join(
  import.meta.dirname,
  "svelte-native-tags-baseline.json"
);

const checkedRoots = ["routes", "lib/components"];

const skippedRoots = [path.join(sourceRoot, "lib/components/ui")];

const listSvelteFiles = (directory: string) => {
  const entries = readdirSync(directory, { recursive: true });

  return entries
    .map((entry) => path.join(directory, String(entry)))
    .filter((file) => file.endsWith(".svelte"))
    .filter((file) => !skippedRoots.some((root) => file.startsWith(root)))
    .toSorted();
};

const baselineSchema = Schema.Record(
  Schema.String,
  Schema.Array(Schema.String)
);

const isBaseline = (value: unknown): value is Baseline =>
  Result.isSuccess(Schema.decodeUnknownResult(baselineSchema)(value));

const readBaseline = () => {
  const parsed: unknown = JSON.parse(readFileSync(baselinePath, "utf-8"));

  if (!isBaseline(parsed)) {
    throw new Error("The native tag baseline must map files to issue lists.");
  }

  return parsed;
};

const main = () => {
  const writeBaseline = process.argv.includes("--write");

  const files = checkedRoots.flatMap((root) =>
    listSvelteFiles(path.join(sourceRoot, root))
  );

  const issues = files
    .flatMap((file) =>
      checkSource(readFileSync(file, "utf-8"), path.relative(repoRoot, file))
    )
    .toSorted(compareIssues);

  if (writeBaseline) {
    writeFileSync(
      baselinePath,
      `${JSON.stringify(groupByFile(issues), null, 2)}\n`
    );
    console.log(
      `svelte-native-tags: baseline written with ${issues.length} sites in ${files.length} files.`
    );

    return;
  }

  const { known, newIssues, stale } = splitByBaseline(issues, readBaseline());

  for (const issue of newIssues) {
    console.log(
      `${issue.file}:${issue.line}:${issue.column}: error svelte-native-tags(${issue.rule}): ${issue.message}`
    );
  }

  if (stale > 0) {
    console.log(
      `svelte-native-tags: ${stale} baseline entries are gone. Run "bun run check:svelte-tags --write" to trim the baseline.`
    );
  }

  if (newIssues.length === 0) {
    console.log(
      `svelte-native-tags: ${known} known sites, 0 new. ${files.length} files checked.`
    );

    return;
  }

  const newFiles = new Set(newIssues.map((issue) => issue.file)).size;

  console.log(
    `svelte-native-tags: ${newIssues.length} new native elements in ${newFiles} files.`
  );
  console.log(
    `svelte-native-tags: Use a $lib/components/ui component, or add "<!-- ${suppressionMarker} reason -->" above the element.`
  );
  process.exit(1);
};

main();
