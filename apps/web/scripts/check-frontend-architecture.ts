import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { checkSource } from "./frontend-architecture";
import type { ArchitectureIssue } from "./frontend-architecture";

const appRoot = path.join(import.meta.dirname, "..");
const repoRoot = path.join(appRoot, "..", "..");
const sourceRoot = path.join(appRoot, "src");

const listSourceFiles = (directory: string) => {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".svelte"))
    ) {
      files.push(full);
    }
  }

  return files;
};

const relativeFile = (file: string) =>
  path.relative(repoRoot, file).split(path.sep).join("/");

const compareIssues = (left: ArchitectureIssue, right: ArchitectureIssue) => {
  if (left.file !== right.file) {
    return left.file < right.file ? -1 : 1;
  }

  if (left.line !== right.line) {
    return left.line - right.line;
  }

  if (left.column !== right.column) {
    return left.column - right.column;
  }

  if (left.rule === right.rule) {
    return 0;
  }

  return left.rule < right.rule ? -1 : 1;
};

const main = () => {
  const files = listSourceFiles(sourceRoot).toSorted();

  const issues = files
    .flatMap((file) =>
      checkSource(relativeFile(file), readFileSync(file, "utf-8"))
    )
    .toSorted(compareIssues);

  for (const issue of issues) {
    console.log(
      `${issue.file}:${issue.line}:${issue.column}: error frontend-architecture(${issue.rule}): ${issue.message}`
    );
  }

  if (issues.length === 0) {
    console.log(`frontend-architecture: 0 issues in ${files.length} files.`);

    return;
  }

  console.log(
    `frontend-architecture: ${issues.length} issues in ${files.length} files.`
  );
  process.exit(1);
};

main();
