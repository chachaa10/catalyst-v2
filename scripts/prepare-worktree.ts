import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Prepare a fresh checkout for local checks and browser tests.
 * The script keeps existing local env files and generated files.
 */
const root = path.resolve(import.meta.dirname, "..");

const run = (command: string, args: string[]): void => {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

run("bun", ["install", "--frozen-lockfile"]);

const localEnv = path.join(root, "apps/web/.env.local");
if (!existsSync(localEnv)) {
  copyFileSync(path.join(root, ".github/ci.env"), localEnv);
  console.log("Wrote apps/web/.env.local from .github/ci.env.");
}

const keyFile = path.join(root, "apps/web/.env.varlock-key");
if (!existsSync(keyFile)) {
  const key = spawnSync("bunx", ["varlock", "generate-key", "--plain"], {
    cwd: root,
    encoding: "utf-8",
  });
  if (key.status !== 0) {
    console.error("Could not generate a local Varlock key.");
    process.exit(key.status ?? 1);
  }
  const value = key.stdout.trim().split(/\s+/u).at(-1) ?? "";
  if (!value) {
    console.error("Varlock returned an empty key.");
    process.exit(1);
  }
  writeFileSync(keyFile, `_VARLOCK_ENV_KEY=${value}\n`);
  console.log("Wrote apps/web/.env.varlock-key.");
}

run("bun", ["run", "db:generate"]);
console.log("Worktree is ready for checks, builds, and tests.");
