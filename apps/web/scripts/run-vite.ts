import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const appRoot = path.join(import.meta.dirname, "..");
const keyPath = path.join(appRoot, ".env.varlock-key");
const keyText = existsSync(keyPath) ? readFileSync(keyPath, "utf-8") : "";

const fileKey = /^_VARLOCK_ENV_KEY=(?<key>.+)$/mu
  .exec(keyText)
  ?.groups?.["key"]?.trim();

const key = process.env["_VARLOCK_ENV_KEY"] ?? fileKey;

if (key === undefined || key === "") {
  console.error(
    "Missing _VARLOCK_ENV_KEY. Run `bunx varlock generate-key --plain` and write the key to apps/web/.env.varlock-key."
  );
  process.exit(1);
}

process.env["_VARLOCK_ENV_KEY"] = key;

const child = spawn("bunx", ["vite", ...process.argv.slice(2)], {
  cwd: appRoot,
  env: process.env,
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
