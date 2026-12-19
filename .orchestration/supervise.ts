#!/usr/bin/env bun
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

const offices = [
  {
    id: "m1",
    name: "Recruitment",
    port: 5191,
    worktree: "/home/chalex/projects/wt-student-recruitment",
    agentFile: "665681dd-2659-4ea.output",
  },
  {
    id: "m2",
    name: "Placement",
    port: 5192,
    worktree: "/home/chalex/projects/wt-student-placement",
    agentFile: "96a8b443-d8de-438.output",
  },
  {
    id: "m3",
    name: "Work & Account",
    port: 5193,
    worktree: "/home/chalex/projects/wt-student-work-account",
    agentFile: "33fedb72-9c9e-454.output",
  },
];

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
  ...offices.map(
    (office): Service => ({
      key: `dev-${office.id}`,
      name: `Dev ${office.id} :${office.port}`,
      unit: `catalyst-orch-${office.id}-dev.service`,
      url: `http://127.0.0.1:${office.port}/login`,
    })
  ),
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
    const match = new RegExp(`^${key}:\\s+(\\d+) kB`, "m").exec(raw);

    return match ? Number(match[1]) / 1024 : null;
  };

  return {
    availableMb: get("MemAvailable") ?? 0,
    freeMb: get("MemFree") ?? 0,
    usedMb: (get("MemTotal") ?? 0) - (get("MemAvailable") ?? 0),
  };
};

const readEvents = () => {
  if (!existsSync(eventsFile)) {
    return [];
  }

  return readFileSync(eventsFile, "utf-8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as { ts: string; office: string }];
      } catch {
        return [];
      }
    });
};

const worktreeFacts = (worktree: string) => {
  try {
    const status = execFileSync("git", ["-C", worktree, "status", "--porcelain"], {
      encoding: "utf-8",
      timeout: 4000,
    });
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

const officeActivity = (office: (typeof offices)[number], now: number) => {
  let silence = -1;
  let workers = 0;
  let newest = 0;

  const files: string[] = [];

  if (existsSync(agentBase)) {
    for (const entry of readdirSync(agentBase, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }

      const tasksDir = path.join(agentBase, entry.name, "tasks");

      if (!existsSync(tasksDir)) {
        continue;
      }

      for (const name of readdirSync(tasksDir)) {
        if (name.endsWith(".output")) {
          files.push(path.join(tasksDir, name));
        }
      }
    }
  }

  for (const fullPath of files) {
    const name = path.basename(fullPath);
    let owner = agentFileOwner.get(fullPath);

    if (name === office.agentFile) {
      owner = office.id;
      agentFileOwner.set(fullPath, owner);
    }

    if (owner === undefined) {
      try {
        const content = readFileSync(fullPath, "utf-8");
        const matched = offices
          .map((candidate) => ({
            id: candidate.id,
            index: content.indexOf(
              `/home/chalex/projects/${path.basename(candidate.worktree)}`
            ),
          }))
          .filter((candidate) => candidate.index >= 0)
          .toSorted((left, right) => left.index - right.index)[0];

        if (matched !== undefined) {
          owner = matched.id;
        } else if (content.includes(office.worktree)) {
          owner = office.id;
        } else {
          continue;
        }

        agentFileOwner.set(fullPath, owner);
      } catch {
        continue;
      }
    }

    if (owner !== office.id) {
      continue;
    }

    let mtime = 0;

    try {
      mtime = statSync(fullPath).mtimeMs;
    } catch {
      continue;
    }

    if (name !== office.agentFile && now - mtime < 20 * 60_000) {
      workers += 1;
    }

    if (mtime > newest) {
      newest = mtime;
    }
  }

  if (newest > 0) {
    silence = Math.round((now - newest) / 1000);
  }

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

const sample = async () => {
  const now = Date.now();
  const mem = memInfo();
  const events = readEvents();
  const parts: string[] = [];

  parts.push(`memAvail=${Math.round(mem.availableMb)}MB`);

  for (const service of services) {
    let up = await checkUrl(service.url);

    if (!up) {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      up = await checkUrl(service.url);
    }

    if (up) {
      parts.push(`${service.key}=ok`);
      continue;
    }

    const active =
      spawnSync("systemctl", ["--user", "is-active", "--quiet", service.unit])
        .status === 0;

    if (active) {
      parts.push(`${service.key}=down`);
      warnings.add(`${service.key} down (unit active)`);
      continue;
    }

    const since = now - (lastRestart.get(service.key) ?? 0);

    if (since > 90_000) {
      lastRestart.set(service.key, now);
      restartCount += 1;
      spawnSync("systemctl", ["--user", "start", service.unit]);
      writeLine(`RESTART ${service.name} via ${service.unit}`);
      parts.push(`${service.key}=restarted`);
    } else {
      parts.push(`${service.key}=down`);
      warnings.add(`${service.key} down`);
    }
  }

  for (const office of offices) {
    const recent = events.filter(
      (event) =>
        event.office === office.id && now - new Date(event.ts).getTime() < 120_000
    ).length;
    const last = events
      .filter((event) => event.office === office.id)
      .toSorted((left, right) => right.ts.localeCompare(left.ts))[0];
    const lastAge = last
      ? Math.round((now - new Date(last.ts).getTime()) / 1000)
      : -1;
    const activity = officeActivity(office, now);
    const wt = worktreeFacts(office.worktree);

    parts.push(
      `${office.id}[ev=${recent},lastEv=${lastAge}s,agent=${activity.silence}s,w=${activity.workers},files=${wt.changed}]`
    );
  }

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
    const activity = officeActivity(office, now);
    const silenceSec = activity.silence;

    if (silenceSec < 0) {
      continue;
    }

    if (silenceSec > 900) {
      alert(
        `${office.id} manager has no transcript activity for ${Math.round(silenceSec / 60)} minutes. Inspect and resume if stopped.`
      );
    } else if (silenceSec > 420) {
      writeLine(
        `WARN ${office.id} manager transcript quiet for ${Math.round(silenceSec / 60)} minutes`
      );
    }
  }
};

writeLine(
  `Supervision started: interval=30s window=${WINDOW_MINUTES}min restarts=${restartCount}`
);

while (Date.now() - startedAt < WINDOW_MINUTES * 60_000) {
  await sample();
  const remaining = WINDOW_MINUTES * 60_000 - (Date.now() - startedAt);

  if (remaining <= 0) {
    break;
  }

  await new Promise((resolve) => setTimeout(resolve, Math.min(INTERVAL_MS, remaining)));
}

const summary = {
  minutes: Math.round((Date.now() - startedAt) / 60_000),
  restarts: restartCount,
  memAvailableMb: Math.round(memInfo().availableMb),
  offices: offices.map((office) => {
    const events = readEvents().filter((event) => event.office === office.id);
    const last = events.toSorted((left, right) =>
      right.ts.localeCompare(left.ts)
    )[0];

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
