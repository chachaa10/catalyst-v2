#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import { existsSync, appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);

const valueOf = (name: string) => {
  const index = args.indexOf(`--${name}`);

  return index === -1 ? undefined : args[index + 1];
};

const fail = (message: string): never => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const office = valueOf("office") ?? fail("Missing --office <m1|m2|m3>");
const kind = valueOf("kind") ?? fail("Missing --kind <event kind>");
const agent = valueOf("agent") ?? "Manager";
const role = valueOf("role") ?? "manager";
const status = valueOf("status") ?? "active";
const task = valueOf("task") ?? "";
const message = valueOf("message") ?? "";
const detail = valueOf("detail") ?? "";

const worktreeList = execFileSync("git", ["worktree", "list", "--porcelain"], {
  encoding: "utf-8",
})
  .split("\n")
  .filter((line) => line.startsWith("worktree "))
  .map((line) => line.slice("worktree ".length).trim());

const currentRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf-8",
}).trim();

const mainRoot =
  process.env["ORCH_ROOT"] ??
  worktreeList.find((candidate) =>
    existsSync(path.join(candidate, ".orchestration", "offices.json"))
  ) ??
  currentRoot;
const dir = path.join(mainRoot, ".orchestration");

mkdirSync(dir, { recursive: true });

const event = {
  ts: new Date().toISOString(),
  office,
  agent,
  role,
  kind,
  status,
  task,
  message,
  detail,
};

appendFileSync(
  path.join(dir, "events.jsonl"),
  `${JSON.stringify(event)}\n`,
  "utf-8"
);

process.stdout.write(`event ${office} ${kind} ${new Date().toISOString()}\n`);
