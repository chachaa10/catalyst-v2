import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type * as NodeTypes from "@types/node";

export type NodeTypesNamespace = typeof NodeTypes;

const root = "/home/chalex/projects/refactor-nuclear-refactor-catalyst";
const orchDir = path.join(root, ".orchestration");
const logsDir = path.join(orchDir, "logs");
const logFile = path.join(orchDir, "supervision.log");
const eventsFile = path.join(orchDir, "events.jsonl");

const agentBase =
  "/tmp/pi-subagents-1000/home-chalex-projects-refactor-nuclear-refactor-catalyst";

mkdirSync(logsDir, { recursive: true });

const WINDOW_MINUTES = 30;
const INTERVAL_MS = 30_000;
const startedAt = Date.now();

interface OfficeConfig {
  agentFile: string;
  id: string;
  name: string;
  port: number;
  worktree: string;
}

interface EventRecord {
  ts: string;
  office: string;
}

const offices: OfficeConfig[] = [];

interface Service {
  key: string;
  name: string;
  unit: string;
  url: string;
}

const services: Service[] = [
  {
    key: "dashboard",
    name: "Dashboard :4317",
    unit: "catalyst-orch-dashboard.service",
    url: "http://127.0.0.1:4317/api/state",
  },
  {
    key: "storage",
    name: "Storage stub :9000",
    unit: "catalyst-orch-storage.service",
    url: "http://127.0.0.1:9000/",
  },
  ...offices.map((office) => ({
    key: `dev-${office.id}`,
    name: `Dev ${office.id} :${office.port}`,
    unit: `catalyst-orch-${office.id}-dev.service`,
    url: `http://127.0.0.1:${office.port}/login`,
  })),
];

const checkUrl = async (url: string) => {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000),
    });

    return response.status < 500;
  } catch {
    return false;
  }
};

const memInfo = () => {
  const raw = readFileSync("/proc/meminfo", "utf-8");

  const get = (key: string) => {
    const match = new RegExp(`^${key}:\\s+(\\d+) kB`, "mu").exec(raw);

    return match ? Number(match[1]) / 1024 : null;
  };

  return {
    availableMb: get("MemAvailable") ?? 0,
    freeMb: get("MemFree") ?? 0,
    usedMb: (get("MemTotal") ?? 0) - (get("MemAvailable") ?? 0),
  };
};

const isEventRecord = (value: unknown): value is EventRecord =>
  typeof value === "object" &&
  value !== null &&
  "ts" in value &&
  typeof value.ts === "string" &&
  "office" in value &&
  typeof value.office === "string";

const parseEvent = (line: string) => {
  try {
    const parsed: unknown = JSON.parse(line);

    return isEventRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const readEvents = () => {
  if (!existsSync(eventsFile)) {
    return [];
  }

  return readFileSync(eventsFile, "utf-8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      const event = parseEvent(line);

      return event === null ? [] : [event];
    });
};

const worktreeFacts = (worktree: string) => {
  try {
    const status = execFileSync(
      "git",
      ["-C", worktree, "status", "--porcelain"],
      {
        encoding: "utf-8",
        timeout: 4000,
      }
    );

    const commit = execFileSync(
      "git",
      ["-C", worktree, "log", "-1", "--format=%h %s"],
      { encoding: "utf-8", timeout: 4000 }
    ).trim();

    return {
      changed: status.split("\n").filter((line) => line.trim() !== "").length,
      commit,
    };
  } catch {
    return { changed: -1, commit: "unavailable" };
  }
};

const lastRestart = new Map<string, number>();
const warnings = new Set<string>();
let restartCount = 0;
const agentFileOwner = new Map<string, string>();

const outputFilesIn = (tasksDir: string) =>
  readdirSync(tasksDir).flatMap((name) =>
    name.endsWith(".output") ? [path.join(tasksDir, name)] : []
  );

const collectTasksFiles = (tasksDir: string) =>
  existsSync(tasksDir) ? outputFilesIn(tasksDir) : [];

const collectAgentFiles = () => {
  if (!existsSync(agentBase)) {
    return [];
  }

  return readdirSync(agentBase, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) {
      return [];
    }

    const tasksDir = path.join(agentBase, entry.name, "tasks");

    return collectTasksFiles(tasksDir);
  });
};

const earliestOwner = (content: string) => {
  let best: { id: string; index: number } | undefined;

  for (const candidate of offices) {
    const index = content.indexOf(
      `/home/chalex/projects/${path.basename(candidate.worktree)}`
    );

    if (index === -1) {
      continue;
    }

    if (best === undefined || index < best.index) {
      best = { id: candidate.id, index };
    }
  }

  return best?.id;
};

const inferredOwner = (fullPath: string, office: OfficeConfig) => {
  try {
    const content = readFileSync(fullPath, "utf-8");
    const matched = earliestOwner(content);

    if (matched !== undefined) {
      return matched;
    }

    return content.includes(office.worktree) ? office.id : null;
  } catch {
    return null;
  }
};

const fileOwner = (fullPath: string, office: OfficeConfig) => {
  const name = path.basename(fullPath);

  if (name === office.agentFile) {
    agentFileOwner.set(fullPath, office.id);

    return office.id;
  }

  const known = agentFileOwner.get(fullPath);

  if (known !== undefined) {
    return known;
  }

  const owner = inferredOwner(fullPath, office);

  if (owner !== undefined) {
    agentFileOwner.set(fullPath, owner);
  }

  return owner;
};

const fileActivity = (fullPath: string, office: OfficeConfig, now: number) => {
  const owner = fileOwner(fullPath, office);

  if (owner !== office.id) {
    return null;
  }

  try {
    const mtime = statSync(fullPath).mtimeMs;

    const isWorker =
      path.basename(fullPath) !== office.agentFile && now - mtime < 20 * 60_000;

    return { isWorker, mtime };
  } catch {
    return null;
  }
};

const officeActivity = (office: OfficeConfig, now: number) => {
  let newest = 0;
  let workers = 0;

  for (const fullPath of collectAgentFiles()) {
    const activity = fileActivity(fullPath, office, now);

    if (activity === null) {
      continue;
    }

    if (activity.isWorker) {
      workers += 1;
    }

    if (activity.mtime > newest) {
      newest = activity.mtime;
    }
  }

  const silence = newest > 0 ? Math.round((now - newest) / 1000) : -1;

  return { silence, workers };
};

const writeLine = (line: string) => {
  const stamped = `${new Date().toISOString()} ${line}`;

  console.log(stamped);
  appendFileSync(logFile, `${stamped}\n`, "utf-8");
};

const alert = (message: string): never => {
  writeLine(`ALERT ${message}`);
  console.log(`SUPERVISION ALERT: ${message}`);
  process.exit(2);
};

const waitForService = async (service: Service) => {
  if (await checkUrl(service.url)) {
    return true;
  }

  await sleep(4000);

  return await checkUrl(service.url);
};

const restartService = (service: Service, now: number) => {
  const active =
    spawnSync("systemctl", ["--user", "is-active", "--quiet", service.unit])
      .status === 0;

  if (active) {
    warnings.add(`${service.key} down (unit active)`);

    return `${service.key}=down`;
  }

  const since = now - (lastRestart.get(service.key) ?? 0);

  if (since > 90_000) {
    lastRestart.set(service.key, now);
    restartCount += 1;
    spawnSync("systemctl", ["--user", "start", service.unit]);
    writeLine(`RESTART ${service.name} via ${service.unit}`);

    return `${service.key}=restarted`;
  }

  warnings.add(`${service.key} down`);

  return `${service.key}=down`;
};

const servicePart = async (service: Service, now: number) => {
  if (await waitForService(service)) {
    return `${service.key}=ok`;
  }

  return restartService(service, now);
};

const sampleServices = async (index: number, parts: string[], now: number) => {
  const service = services[index];

  if (service === undefined) {
    return;
  }

  parts.push(await servicePart(service, now));
  await sampleServices(index + 1, parts, now);
};

const recentEventCount = (
  events: EventRecord[],
  officeId: string,
  now: number
) =>
  events.filter(
    (event) =>
      event.office === officeId && now - new Date(event.ts).getTime() < 120_000
  ).length;

const lastEvent = (events: EventRecord[], officeId: string) => {
  let latest: EventRecord | undefined;

  for (const event of events) {
    if (event.office !== officeId) {
      continue;
    }

    if (latest === undefined || event.ts.localeCompare(latest.ts) > 0) {
      latest = event;
    }
  }

  return latest;
};

const eventAgeSeconds = (event: EventRecord | undefined, now: number) =>
  event === undefined
    ? -1
    : Math.round((now - new Date(event.ts).getTime()) / 1000);

const officePart = (
  office: OfficeConfig,
  now: number,
  events: EventRecord[]
) => {
  const recent = recentEventCount(events, office.id, now);
  const last = lastEvent(events, office.id);
  const lastAge = eventAgeSeconds(last, now);
  const activity = officeActivity(office, now);
  const wt = worktreeFacts(office.worktree);

  return `${office.id}[ev=${recent},lastEv=${lastAge}s,agent=${activity.silence}s,w=${activity.workers},files=${wt.changed}]`;
};

const monitorOfficeSilence = (office: OfficeConfig, now: number) => {
  const silenceSec = officeActivity(office, now).silence;

  if (silenceSec < 0) {
    return;
  }

  if (silenceSec > 900) {
    alert(
      `${office.id} manager has no transcript activity for ${Math.round(silenceSec / 60)} minutes. Inspect and resume if stopped.`
    );

    return;
  }

  if (silenceSec > 420) {
    writeLine(
      `WARN ${office.id} manager transcript quiet for ${Math.round(silenceSec / 60)} minutes`
    );
  }
};

const sample = async () => {
  const now = Date.now();
  const mem = memInfo();
  const events = readEvents();
  const parts: string[] = [];

  parts.push(`memAvail=${Math.round(mem.availableMb)}MB`);

  await sampleServices(0, parts, now);

  parts.push(...offices.map((office) => officePart(office, now, events)));

  writeLine(parts.join(" "));

  for (const warning of warnings) {
    writeLine(`WARN ${warning}`);
  }

  warnings.clear();

  if (mem.availableMb < 350) {
    alert(
      `memory critically low: ${Math.round(mem.availableMb)} MB available. Close browser sessions or reduce parallel workers.`
    );
  }

  if (mem.availableMb < 800) {
    writeLine(`WARN memory low: ${Math.round(mem.availableMb)} MB available`);
  }

  for (const office of offices) {
    monitorOfficeSilence(office, now);
  }
};

writeLine(
  `Supervision started: interval=30s window=${WINDOW_MINUTES}min restarts=${restartCount}`
);

const runWindow = async () => {
  if (Date.now() - startedAt >= WINDOW_MINUTES * 60_000) {
    return;
  }

  await sample();
  const remaining = WINDOW_MINUTES * 60_000 - (Date.now() - startedAt);

  if (remaining > 0) {
    await sleep(Math.min(INTERVAL_MS, remaining));
    await runWindow();
  }
};

await runWindow();

const summary = {
  minutes: Math.round((Date.now() - startedAt) / 60_000),
  restarts: restartCount,
  memAvailableMb: Math.round(memInfo().availableMb),
  offices: offices.map((office) => {
    const events = readEvents().filter((event) => event.office === office.id);
    const last = lastEvent(events, office.id);

    return {
      id: office.id,
      eventCount: events.length,
      lastEvent: last?.ts ?? null,
      worktree: worktreeFacts(office.worktree),
    };
  }),
};

writeLine(`SUPERVISION WINDOW COMPLETE ${JSON.stringify(summary)}`);

console.log(`SUPERVISION SUMMARY: ${JSON.stringify(summary)}`);

process.exit(0);
