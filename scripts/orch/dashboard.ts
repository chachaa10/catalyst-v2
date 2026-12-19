#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "../..");
const orchDir = path.join(repoRoot, ".orchestration");

mkdirSync(orchDir, { recursive: true });

const eventsFile = path.join(orchDir, "events.jsonl");
const officesFile = path.join(orchDir, "offices.json");
const htmlFile = path.join(import.meta.dirname, "dashboard.html");

interface OfficeConfig {
  accent: string;
  branch: string;
  id: string;
  manager: string;
  name: string;
  path: string;
  port: number;
  scope: string;
}

interface AgentEvent {
  agent: string;
  detail: string;
  kind: string;
  message: string;
  office: string;
  role: string;
  status: string;
  task: string;
  ts: string;
}

const readOffices = () =>
  (JSON.parse(readFileSync(officesFile, "utf-8")) as { offices: OfficeConfig[] })
    .offices;

const readEvents = (): AgentEvent[] => {
  if (!existsSync(eventsFile)) {
    return [];
  }

  return readFileSync(eventsFile, "utf-8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as AgentEvent];
      } catch {
        return [];
      }
    });
};

const findPackageDir = (entryPrefix: string, packageName: string) => {
  const bunDir = path.join(repoRoot, "node_modules", ".bun");
  const entry = readdirSync(bunDir).find((name) => name.startsWith(entryPrefix));

  return entry === undefined
    ? null
    : path.join(bunDir, entry, "node_modules", packageName);
};

const buildCss = async () => {
  const nodeDir = findPackageDir("@tailwindcss+node@", "@tailwindcss/node");
  const twDir = findPackageDir("tailwindcss@", "tailwindcss");

  if (nodeDir === null || twDir === null) {
    return "";
  }

  const { compile } = (await import(
    path.join(nodeDir, "dist", "index.mjs")
  )) as {
    compile: (
      css: string,
      options: { base: string; onDependency: () => void }
    ) => Promise<{ build: (candidates: string[]) => string }>;
  };

  const compiler = await compile('@import "tailwindcss";', {
    base: twDir,
    onDependency: () => undefined,
  });

  const source = readFileSync(htmlFile, "utf-8");
  const candidates = [
    ...new Set(
      source
        .split(/[\s"'`<>={}()]+/u)
        .map((token) => token.replace(/^\$+|\$+$/gu, ""))
        .filter(
          (token) =>
            token.length > 1 &&
            /^[a-zA-Z!@:/[\]%.0-9_-]+$/u.test(token)
        )
    ),
  ];

  return compiler.build(candidates);
};

const cssPromise = buildCss();
const css = await cssPromise;

let gitCache = {
  fetchedAt: 0,
  value: new Map<string, GitInfo>(),
};

interface GitInfo {
  branch: string;
  changedFiles: string[];
  lastCommit: string;
  path: string;
}

const gitInfoFor = (office: OfficeConfig, now: number): GitInfo | null => {
  const worktreePath = path.resolve(repoRoot, office.path);

  if (now - gitCache.fetchedAt > 1000) {
    gitCache = { fetchedAt: now, value: new Map() };
  }

  const cached = gitCache.value.get(office.id);

  if (cached !== undefined) {
    return cached;
  }

  if (!existsSync(worktreePath)) {
    return null;
  }

  try {
    const branch = execFileSync(
      "git",
      ["-C", worktreePath, "rev-parse", "--abbrev-ref", "HEAD"],
      { encoding: "utf-8" }
    ).trim();

    const status = execFileSync(
      "git",
      ["-C", worktreePath, "status", "--porcelain"],
      { encoding: "utf-8" }
    );

    const changedFiles = status
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => line.slice(3).trim())
      .slice(0, 40);

    let lastCommit = "";

    try {
      lastCommit = execFileSync(
        "git",
        ["-C", worktreePath, "log", "-1", "--format=%h %s"],
        { encoding: "utf-8" }
      ).trim();
    } catch {
      lastCommit = "";
    }

    const info = { branch, changedFiles, lastCommit, path: worktreePath };
    gitCache.value.set(office.id, info);

    return info;
  } catch {
    return null;
  }
};

const deriveOffice = (
  office: OfficeConfig,
  events: AgentEvent[],
  now: number
) => {
  const own = events
    .filter((event) => event.office === office.id)
    .toSorted((left, right) => right.ts.localeCompare(left.ts));

  const latest = own[0] ?? null;

  const byAgent = new Map<string, AgentEvent>();

  for (const event of own) {
    if (!byAgent.has(event.agent)) {
      byAgent.set(event.agent, event);
    }
  }

  const agents = [...byAgent.values()].map((event) => ({
    agent: event.agent,
    role: event.role,
    status: event.status === "done" || event.status === "passed"
      ? "done"
      : event.status,
    latestTask: event.task,
    latestMessage: event.message,
    ts: event.ts,
  }));

  const counts = {
    active: agents.filter((agent) => agent.status === "active").length,
    blocked: agents.filter((agent) => agent.status === "blocked").length,
    done: own.filter(
      (event) =>
        event.kind === "task_done" ||
        event.kind === "worker_delivered" ||
        event.kind === "review_passed"
    ).length,
  };

  const status = latest === null
    ? "idle"
    : latest.status === "done" || latest.status === "passed"
      ? "done"
      : latest.status;

  return {
    ...office,
    status,
    latest,
    agents,
    counts,
    events: own.slice(0, 60),
    git: gitInfoFor(office, now),
  };
};

const state = () => {
  const now = Date.now();
  const offices = readOffices();
  const events = readEvents();
  const derived = offices.map((office) => deriveOffice(office, events, now));

  return {
    totalEvents: events.length,
    agentCount: derived.reduce((sum, office) => sum + office.agents.length, 0),
    blockedCount: derived.reduce(
      (sum, office) => sum + office.counts.blocked,
      0
    ),
    timeline: events
      .toSorted((left, right) => right.ts.localeCompare(left.ts))
      .slice(0, 60),
    offices: derived,
  };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const port = 4317;

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: async (request) => {
    const { pathname } = new URL(request.url);

    if (pathname === "/") {
      return new Response(readFileSync(htmlFile), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }

    if (pathname === "/styles.css") {
      return new Response(await cssPromise, {
        headers: { "content-type": "text/css; charset=utf-8" },
      });
    }

    if (pathname === "/api/state") {
      return json(state());
    }

    if (pathname === "/api/event" && request.method === "POST") {
      try {
        const input = (await request.json()) as Partial<AgentEvent>;
        const offices = readOffices();

        if (
          typeof input.office !== "string" ||
          !offices.some((office) => office.id === input.office)
        ) {
          return json({ error: "Unknown office" }, 400);
        }

        const event: AgentEvent = {
          agent: input.agent ?? "Manager",
          detail: input.detail ?? "",
          kind: input.kind ?? "note",
          message: input.message ?? "",
          office: input.office,
          role: input.role ?? "manager",
          status: input.status ?? "active",
          task: input.task ?? "",
          ts: input.ts ?? new Date().toISOString(),
        };

        mkdirSync(orchDir, { recursive: true });
        appendFileSync(eventsFile, `${JSON.stringify(event)}\n`, "utf-8");

        return json({ ok: true });
      } catch {
        return json({ error: "Invalid event" }, 400);
      }
    }

    return json({ error: "Not found" }, 404);
  },
});

process.stdout.write(`Dashboard live at http://127.0.0.1:${port}/\n`);
