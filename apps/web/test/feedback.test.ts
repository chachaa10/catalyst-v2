import type { Dirent } from "node:fs";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ROUTE_ROOT = path.join(import.meta.dirname, "../src/routes/admin");

const routePath = (file: string) =>
  path.relative(ROUTE_ROOT, file).split(path.sep).join("/");

const actionFiles: (directory: string) => string[] = (directory) => {
  const entries = readdirSync(directory, {
    withFileTypes: true,
  }) satisfies Dirent[];

  return entries.flatMap((entry) => {
    const target = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return actionFiles(target);
    }

    return entry.name === "+page.server.ts" ? [target] : [];
  });
};

const exportsActions = (source: string) =>
  /\bexport const actions\b/u.test(source);

const importsRegister = (source: string) =>
  /from\s+["'][^"']*feedback\/register(?:\.js|\.ts)?["']/u.test(source);

const routesWithActions = () =>
  actionFiles(ROUTE_ROOT)
    .filter((file) =>
      exportsActions(readFileSync(file, "utf-8") satisfies string)
    )
    .map((file) => routePath(file))
    .toSorted();

describe("the admin action feedback register", () => {
  it("is imported by every action file", () => {
    const uncovered = routesWithActions().filter(
      (route) =>
        !importsRegister(
          readFileSync(path.join(ROUTE_ROOT, route), "utf-8") satisfies string
        )
    );

    expect(
      uncovered,
      "Every admin action file imports `feedback` and `fill` so the action shows its result."
    ).toStrictEqual([]);
  });
});
