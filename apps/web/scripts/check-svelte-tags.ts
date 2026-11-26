import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  checkSource,
  compareIssues,
  groupByFile,
  splitByBaseline,
  suppressionMarker,
} from "./svelte-tags";
import type { Baseline } from "./svelte-tags";

/**
 * Fail when app markup uses a native element that has a Catalyst component.
 *
 * Known sites live in `svelte-native-tags-baseline.json`. The check fails on a
 * new site only. Run `bun run check:svelte-tags --write` after a migration to
 * trim the baseline. Do not run it to accept a new violation.
 */

const appRoot = path.join(import.meta.dirname, "..");
const repoRoot = path.join(appRoot, "..", "..");
const sourceRoot = path.join(appRoot, "src");
const baselinePath = path.join(
  import.meta.dirname,
  "svelte-native-tags-baseline.json"
);

/** Directories under `src` that hold app markup. */
const checkedRoots = ["routes", "lib/components"];

/** The primitives wrap native elements, so the check skips them. */
const skippedRoots = [path.join(sourceRoot, "lib/components/ui")];

const listSvelteFiles = (directory: string): string[] => {
  const entries = readdirSync(directory, { recursive: true });

  return entries
    .map((entry) => path.join(directory, String(entry)))
    .filter((file) => file.endsWith(".svelte"))
    .filter((file) => !skippedRoots.some((root) => file.startsWith(root)))
    .toSorted();
};

const readBaseline = (): Baseline =>
  JSON.parse(readFileSync(baselinePath, "utf-8")) as Baseline;

const main = (): void => {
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
