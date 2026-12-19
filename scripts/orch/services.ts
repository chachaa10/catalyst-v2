#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "../..");
const logsDir = path.join(repoRoot, ".orchestration", "logs");
mkdirSync(logsDir, { recursive: true });

const bun = "/home/chalex/.bun/bin/bun";
const bunx = "/usr/bin/bunx";
const basePath =
  "/home/chalex/.nvm/versions/node/v26.13.1/bin:/home/chalex/.bun/bin:/usr/local/bin:/usr/bin:/bin";

interface ServiceDef {
  command: string[];
  cwd: string;
  description: string;
  env?: Record<string, string>;
  healthUrl: string;
  log: string;
  restartSec: number;
  unit: string;
}

const officeApps = [
  {
    dir: "/home/chalex/projects/wt-student-recruitment/apps/web",
    id: "m1",
    port: 5191,
  },
  {
    dir: "/home/chalex/projects/wt-student-placement/apps/web",
    id: "m2",
    port: 5192,
  },
  {
    dir: "/home/chalex/projects/wt-student-work-account/apps/web",
    id: "m3",
    port: 5193,
  },
];

const services: ServiceDef[] = [
  {
    command: [bun, "scripts/orch/dashboard.ts"],
    cwd: repoRoot,
    description: "Catalyst orchestration dashboard",
    healthUrl: "http://127.0.0.1:4317/api/state",
    log: "unit-dashboard.log",
    restartSec: 3,
    unit: "catalyst-orch-dashboard.service",
  },
  {
    command: [bun, "scripts/orch/storage-stub.ts"],
    cwd: repoRoot,
    description: "Catalyst storage stub",
    healthUrl: "http://127.0.0.1:9000/",
    log: "unit-storage.log",
    restartSec: 3,
    unit: "catalyst-orch-storage.service",
  },
  ...officeApps.map(
    (office): ServiceDef => ({
      command: [
        bunx,
        "vp",
        "dev",
        "--host",
        "127.0.0.1",
        "--port",
        String(office.port),
        "--strictPort",
      ],
      cwd: office.dir,
      description: `Catalyst office ${office.id} dev server`,
      env: { NODE_OPTIONS: "--max-old-space-size=1536" },
      healthUrl: `http://127.0.0.1:${office.port}/login`,
      log: `unit-${office.id}-dev.log`,
      restartSec: 5,
      unit: `catalyst-orch-${office.id}-dev.service`,
    })
  ),
  {
    command: [bun, ".orchestration/supervise.ts"],
    cwd: repoRoot,
    description: "Catalyst manager supervision watch",
    healthUrl: "",
    log: "unit-supervisor.log",
    restartSec: 10,
    unit: "catalyst-orch-supervisor.service",
  },
];

const run = (command: string, args: string[]) =>
  spawnSync(command, args, { encoding: "utf8" });

const isActive = (unit: string) =>
  run("systemctl", ["--user", "is-active", "--quiet", unit]).status === 0;

const startService = (service: ServiceDef) => {
  if (isActive(service.unit)) {
    console.log(`active   ${service.unit}`);
    return;
  }

  run("systemctl", ["--user", "stop", service.unit]);
  run("systemctl", ["--user", "reset-failed", service.unit]);

  const logPath = path.join(logsDir, service.log);
  const args = [
    "--user",
    `--unit=${service.unit}`,
    `--description=${service.description}`,
    `--working-directory=${service.cwd}`,
    "--property=Restart=always",
    `--property=RestartSec=${service.restartSec}`,
    "--property=StartLimitIntervalSec=0",
    "--property=StartLimitBurst=0",
    `--property=StandardOutput=append:${logPath}`,
    `--property=StandardError=append:${logPath}`,
    `--setenv=PATH=${basePath}`,
    ...Object.entries(service.env ?? {}).map(
      ([key, value]) => `--setenv=${key}=${value}`
    ),
    "--",
    ...service.command,
  ];
  const result = run("systemd-run", args);

  if (result.status !== 0) {
    console.error(`failed   ${service.unit} ${result.stderr.trim()}`);
    process.exitCode = 1;
    return;
  }

  console.log(`started  ${service.unit}`);
};

const stopServices = () => {
  for (const service of services) {
    run("systemctl", ["--user", "stop", service.unit]);
    run("systemctl", ["--user", "reset-failed", service.unit]);
    console.log(`stopped  ${service.unit}`);
  }
};

const showStatus = async () => {
  for (const service of services) {
    const active = run("systemctl", [
      "--user",
      "is-active",
      service.unit,
    ]).stdout.trim();
    let health = "n/a";

    if (service.healthUrl !== "") {
      const response = await fetch(service.healthUrl, {
        signal: AbortSignal.timeout(2000),
      }).catch(() => null);
      health = response === null ? "down" : `http ${response.status}`;
      if (response !== null) {
        await response.body?.cancel().catch(() => undefined);
      }
    }

    console.log(`${active.padEnd(8)} ${health.padEnd(8)} ${service.unit}`);
  }
};

const command = process.argv[2] ?? "status";

if (command === "up") {
  for (const service of services) {
    startService(service);
  }
} else if (command === "down") {
  stopServices();
} else if (command === "restart") {
  stopServices();
  for (const service of services) {
    startService(service);
  }
} else {
  await showStatus();
}
