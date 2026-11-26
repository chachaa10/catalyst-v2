import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ROUTE_ROOT = path.join(import.meta.dirname, "../src/routes/admin");

/**
 * An action file that holds no result to announce, with the reason the register
 * holds no row for it. Keep this list short and write the reason.
 */
const allowed = new Map<string, string>();

/** The route path of one action file, for example `students/+page.server.ts`. */
const routePath = (file: string) =>
  path.relative(ROUTE_ROOT, file).split(path.sep).join("/");

const actionFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return actionFiles(target);
    }
    return entry.name === "+page.server.ts" ? [target] : [];
  });

const exportsActions = (source: string) =>
  /\bexport const actions\b/u.test(source);

const importsRegister = (source: string) =>
  /from\s+["'][^"']*feedback\/register(?:\.js|\.ts)?["']/u.test(source);

/** The route paths of every admin page that exports actions, sorted. */
const routesWithActions = () =>
  actionFiles(ROUTE_ROOT)
    .filter((file) => exportsActions(readFileSync(file, "utf-8")))
    .map((file) => routePath(file))
    .toSorted();

describe("the admin action feedback register", () => {
  it("is imported by every action file, or the file holds an allow-list reason", () => {
    const uncovered = routesWithActions().filter((route) => {
      if (allowed.has(route)) {
        return false;
      }
      return !importsRegister(
        readFileSync(path.join(ROUTE_ROOT, route), "utf-8")
      );
    });

    expect(
      uncovered,
      "Every admin action file shows the register text. Import `feedback` and `fill`, or add the file to the allow-list with the reason it holds no row."
    ).toEqual([]);
  });

  it("holds a written reason for each allow-list entry", () => {
    for (const [route, reason] of allowed) {
      expect(reason.trim().length, `${route} needs a reason`).toBeGreaterThan(
        0
      );
    }
  });

  it("holds no allow-list entry for a file that no longer holds actions", () => {
    const live = new Set(routesWithActions());
    expect([...allowed.keys()].filter((route) => !live.has(route))).toEqual([]);
  });
});
