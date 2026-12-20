import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readSync,
  statSync,
} from "node:fs";
import path from "node:path";

import { Option, Schema } from "effect";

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

const officeConfigSchema = Schema.Struct({
  accent: Schema.String,
  branch: Schema.String,
  id: Schema.String,
  manager: Schema.String,
  name: Schema.String,
  path: Schema.String,
  port: Schema.Finite,
  scope: Schema.String,
});

const officesFileSchema = Schema.fromJsonString(
  Schema.Struct({
    offices: Schema.Array(officeConfigSchema),
  })
);

const agentEventSchema = Schema.Struct({
  agent: Schema.String,
  detail: Schema.String,
  kind: Schema.String,
  message: Schema.String,
  office: Schema.String,
  role: Schema.String,
  status: Schema.String,
  task: Schema.String,
  ts: Schema.String,
});

const agentEventJsonSchema = Schema.fromJsonString(agentEventSchema);

const eventInputSchema = Schema.Struct({
  agent: Schema.optional(Schema.NullOr(Schema.String)),
  detail: Schema.optional(Schema.NullOr(Schema.String)),
  kind: Schema.optional(Schema.NullOr(Schema.String)),
  message: Schema.optional(Schema.NullOr(Schema.String)),
  office: Schema.optional(Schema.NullOr(Schema.String)),
  role: Schema.optional(Schema.NullOr(Schema.String)),
  status: Schema.optional(Schema.NullOr(Schema.String)),
  task: Schema.optional(Schema.NullOr(Schema.String)),
  ts: Schema.optional(Schema.NullOr(Schema.String)),
});

const eventInputJsonSchema = Schema.fromJsonString(eventInputSchema);

const textJsonSchema = Schema.fromJsonString(Schema.String);

const readOffices = () =>
  Schema.decodeSync(officesFileSchema)(readFileSync(officesFile, "utf-8"))
    .offices;

const readEvents = () => {
  if (!existsSync(eventsFile)) {
    return [];
  }

  return readFileSync(eventsFile, "utf-8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      const decoded = Schema.decodeOption(agentEventJsonSchema)(line);

      return Option.isSome(decoded) ? [decoded.value] : [];
    });
};

const findPackageDir = (entryPrefix: string, packageName: string) => {
  const bunDir = path.join(repoRoot, "node_modules", ".bun");

  const entry = readdirSync(bunDir).find((name) =>
    name.startsWith(entryPrefix)
  );

  return entry === undefined
    ? null
    : path.join(bunDir, entry, "node_modules", packageName);
};

interface CssCompilerModule {
  compile: (
    css: string,
    options: { base: string; onDependency: () => null }
  ) => Promise<{ build: (candidates: string[]) => string }>;
}

const isCssCompilerModule = (value: unknown): value is CssCompilerModule =>
  value !== null &&
  typeof value === "object" &&
  "compile" in value &&
  typeof value.compile === "function";

const buildCss = async () => {
  const nodeDir = findPackageDir("@tailwindcss+node@", "@tailwindcss/node");
  const twDir = findPackageDir("tailwindcss@", "tailwindcss");

  if (nodeDir === null || twDir === null) {
    return "";
  }

  const module: unknown = await import(path.join(nodeDir, "dist", "index.mjs"));

  if (!isCssCompilerModule(module)) {
    return "";
  }

  const { compile } = module;

  const compiler = await compile('@import "tailwindcss";', {
    base: twDir,
    onDependency: () => null,
  });

  const source = readFileSync(htmlFile, "utf-8");

  const candidates = [
    ...new Set(
      source
        .split(/[\s"'`<>={}()]+/u)
        .map((token) => token.replaceAll(/^\$+|\$+$/gu, ""))
        .filter(
          (token) =>
            token.length > 1 && /^[a-zA-Z!@:/[\]%.0-9_-]+$/u.test(token)
        )
    ),
  ];

  return compiler.build(candidates);
};

const cssPromise = buildCss();

await cssPromise;

let gitCache = {
  fetchedAt: 0,
  value: new Map<string, GitInfo>(),
};

const AGENT_BASE =
  "/tmp/pi-subagents-1000/home-chalex-projects-refactor-nuclear-refactor-catalyst";

interface OfficeMarkerMap {
  [name: string]: string;
}

interface ManagerFileMap {
  [fileName: string]: string;
}

const officeMarkers: OfficeMarkerMap = {
  "wt-student-recruitment": "m1",
  "wt-student-placement": "m2",
  "wt-student-work-account": "m3",
};

const managerFiles: ManagerFileMap = {
  "665681dd-2659-4ea.output": "m1",
  "96a8b443-d8de-438.output": "m2",
  "33fedb72-9c9e-454.output": "m3",
};

interface AgentFileMeta {
  key: string;
  lastText: string;
  lastTool: string;
  name: string;
  office: string;
  role: string;
}

const agentFileMeta = new Map<string, AgentFileMeta>();

const readRange = (file: string, start: number, length: number) => {
  const fd = openSync(file, "r");

  try {
    const buffer = Buffer.alloc(length);
    const read = readSync(fd, buffer, 0, length, start);

    return buffer.subarray(0, read).toString("utf-8");
  } finally {
    closeSync(fd);
  }
};

const agentOutputFiles = () => {
  if (!existsSync(AGENT_BASE)) {
    return [];
  }

  const files: string[] = [];

  for (const session of readdirSync(AGENT_BASE, { withFileTypes: true })) {
    if (!session.isDirectory()) {
      continue;
    }

    const tasksDir = path.join(AGENT_BASE, session.name, "tasks");

    if (!existsSync(tasksDir)) {
      continue;
    }

    for (const file of readdirSync(tasksDir)) {
      if (file.endsWith(".output")) {
        files.push(path.join(tasksDir, file));
      }
    }
  }

  return files;
};

const decodeJsonText = (raw: string) => {
  const decoded = Schema.decodeOption(textJsonSchema)(`"${raw}"`);

  return Option.isSome(decoded)
    ? decoded.value
    : raw.replaceAll("\\n", " ").replaceAll('\\"', '"');
};

const parseAgentFile = (file: string, size: number, mtimeMs: number) => {
  const key = `${size}:${mtimeMs}`;
  const cached = agentFileMeta.get(file);

  if (cached !== undefined && cached.key === key) {
    return cached;
  }

  const name0 = path.basename(file);
  const head = readRange(file, 0, Math.min(size, 24_000));
  const tailLength = Math.min(size, 80_000);
  const tail = readRange(file, Math.max(0, size - tailLength), tailLength);

  const nameMatch =
    /(?:You are \\?"|Name: )(?<name>(?:Manager|Worker|Reviewer): [^"\\\n]{1,90})/u.exec(
      head
    );

  const name = nameMatch?.groups?.name ?? name0.replace(".output", "");

  let role = "agent";

  if (name.startsWith("Manager")) {
    role = "manager";
  } else if (name.startsWith("Reviewer")) {
    role = "reviewer";
  } else if (name.startsWith("Worker")) {
    role = "worker";
  }

  const [marker] = Object.entries(officeMarkers)
    .map(([markerName, officeId]) => ({
      index: head.indexOf(markerName),
      officeId,
    }))
    .filter((candidate) => candidate.index >= 0)
    .toSorted((left, right) => left.index - right.index);

  const office = marker?.officeId ?? managerFiles[name0] ?? "";

  let lastTool = "";
  let lastText = "";

  const toolMatches = [...tail.matchAll(/"toolName":"(?<toolName>[^"]+)"/gu)];

  if (toolMatches.length > 0) {
    lastTool = toolMatches.at(-1)?.groups?.toolName ?? "";
  }

  const textMatches = [
    ...tail.matchAll(/"text":"(?<text>(?:[^"\\]|\\.){6,400})"/gu),
  ];

  if (textMatches.length > 0) {
    lastText = decodeJsonText(textMatches.at(-1)?.groups?.text ?? "")
      .replaceAll(/\s+/gu, " ")
      .trim()
      .slice(0, 180);
  }

  const meta: AgentFileMeta = { key, lastText, lastTool, name, office, role };
  agentFileMeta.set(file, meta);

  return meta;
};

const collectLiveAgents = (now: number) => {
  const agents: {
    ageSec: number;
    id: string;
    lastText: string;
    lastTool: string;
    name: string;
    office: string;
    role: string;
  }[] = [];

  for (const file of agentOutputFiles()) {
    let stat;

    try {
      stat = statSync(file);
    } catch {
      continue;
    }

    const ageMs = now - stat.mtimeMs;

    if (ageMs < 0 || ageMs > 180 * 60_000) {
      continue;
    }

    const meta = parseAgentFile(file, stat.size, stat.mtimeMs);

    if (meta.office === "") {
      continue;
    }

    if (meta.role !== "manager" && ageMs > 25 * 60_000) {
      continue;
    }

    agents.push({
      ageSec: Math.max(0, Math.round(ageMs / 1000)),
      id: path.basename(file, ".output"),
      lastText: meta.lastText,
      lastTool: meta.lastTool,
      name: meta.name,
      office: meta.office,
      role: meta.role,
    });
  }

  return agents.toSorted((left, right) => left.ageSec - right.ageSec);
};

const readHost = () => {
  try {
    const raw = readFileSync("/proc/meminfo", "utf-8");

    const kb = (key: string) =>
      Number(new RegExp(`^${key}:\\s+(\\d+)`, "mu").exec(raw)?.[1] ?? 0);

    const totalKb = kb("MemTotal");
    const availableKb = kb("MemAvailable");
    const load1 = Number(readFileSync("/proc/loadavg", "utf-8").split(" ")[0]);

    return {
      load1: Number.isFinite(load1) ? load1 : 0,
      memAvailableMb: Math.round(availableKb / 1024),
      memTotalMb: Math.round(totalKb / 1024),
    };
  } catch {
    return { load1: 0, memAvailableMb: 0, memTotalMb: 0 };
  }
};

interface ServiceHealth {
  id: string;
  label: string;
  latencyMs: number | null;
  status: number | null;
  up: boolean;
  url: string;
}

interface ServiceCache {
  at: number;
  value: ServiceHealth[];
}

let serviceCache: ServiceCache = { at: 0, value: [] };

const readServices = async (now: number) => {
  if (now - serviceCache.at < 5000 && serviceCache.value.length > 0) {
    return serviceCache.value;
  }

  const defs = [
    { id: "dashboard", label: "Dashboard", url: "http://127.0.0.1:4317/" },
    { id: "storage", label: "Storage stub", url: "http://127.0.0.1:9000/" },
  ];

  const value = await Promise.all(
    defs.map(async (def) => {
      const started = Date.now();

      try {
        const res = await fetch(def.url, {
          redirect: "manual",
          signal: AbortSignal.timeout(1500),
        });

        const { body } = res;

        if (body !== null) {
          await body.cancel().catch(() => null);
        }

        return {
          ...def,
          latencyMs: Date.now() - started,
          status: res.status,
          up: res.status > 0 && res.status < 500,
        };
      } catch {
        return { ...def, latencyMs: null, status: null, up: false };
      }
    })
  );

  serviceCache = { at: now, value };

  return value;
};

interface GitInfo {
  branch: string;
  changedFiles: string[];
  lastCommit: string;
  path: string;
  recentFiles: { ageSec: number; path: string }[];
}

const gitInfoFor = (office: OfficeConfig, now: number) => {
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

    const recentFiles = changedFiles
      .map((file) => {
        try {
          const stat = statSync(path.join(worktreePath, file));

          return {
            ageSec: Math.max(0, Math.round((now - stat.mtimeMs) / 1000)),
            path: file,
          };
        } catch {
          return null;
        }
      })
      .filter((row): row is { ageSec: number; path: string } => row !== null)
      .toSorted((left, right) => left.ageSec - right.ageSec)
      .slice(0, 12);

    const info = {
      branch,
      changedFiles,
      lastCommit,
      path: worktreePath,
      recentFiles,
    };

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
    status:
      event.status === "done" || event.status === "passed"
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

  let status = latest?.status ?? "idle";

  if (status === "done" || status === "passed") {
    status = "done";
  }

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

const state = async () => {
  const now = Date.now();
  const offices = readOffices();
  const events = readEvents();
  const liveAgents = collectLiveAgents(now);
  const services = await readServices(now);

  const derived = offices.map((office) => {
    const base = deriveOffice(office, events, now);
    const ownAgents = liveAgents.filter((agent) => agent.office === office.id);

    return {
      ...base,
      liveAgents: ownAgents,
      liveActive: ownAgents.filter((agent) => agent.ageSec < 90).length,
      agentCount: Math.max(base.agents.length, ownAgents.length),
    };
  });

  return {
    generatedAt: now,
    host: readHost(),
    services,
    totalEvents: events.length,
    agentCount: derived.reduce((sum, office) => sum + office.agentCount, 0),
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

interface JsonErrorBody {
  error: string;
}

interface JsonOkBody {
  ok: boolean;
}

type JsonBody = Awaited<ReturnType<typeof state>> | JsonErrorBody | JsonOkBody;

const json = (body: JsonBody, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

interface BunServeOptions {
  fetch: (request: Request) => Promise<Response> | Response;
  hostname: string;
  port: number;
}

interface BunRuntime {
  serve: (options: BunServeOptions) => void;
}

declare const Bun: BunRuntime;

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
      return json(await state());
    }

    if (pathname === "/api/event" && request.method === "POST") {
      try {
        const input = Schema.decodeOption(eventInputJsonSchema)(
          await request.text()
        );

        if (Option.isNone(input)) {
          return json({ error: "Invalid event" }, 400);
        }

        const { office } = input.value;
        const offices = readOffices();

        if (
          office === undefined ||
          office === null ||
          !offices.some((candidate) => candidate.id === office)
        ) {
          return json({ error: "Unknown office" }, 400);
        }

        const event: AgentEvent = {
          agent: input.value.agent ?? "Manager",
          detail: input.value.detail ?? "",
          kind: input.value.kind ?? "note",
          message: input.value.message ?? "",
          office,
          role: input.value.role ?? "manager",
          status: input.value.status ?? "active",
          task: input.value.task ?? "",
          ts: input.value.ts ?? new Date().toISOString(),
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
