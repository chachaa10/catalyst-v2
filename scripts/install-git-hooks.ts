import { spawnSync } from "node:child_process";

const hooksPath = ".githooks";

const result = spawnSync(
  "git",
  ["config", "--local", "core.hooksPath", hooksPath],
  {
    stdio: "inherit",
  }
);

if (result.status !== 0) {
  console.warn(
    `Could not set core.hooksPath to ${hooksPath}. Run bun run hooks:install by hand.`
  );
  process.exit(0);
}

console.log(`Git hooks path set to ${hooksPath}.`);
