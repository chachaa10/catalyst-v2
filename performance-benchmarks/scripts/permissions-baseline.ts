import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

import { BASE, DATABASE, login, stats } from "./lib.ts";

const sleep: (milliseconds: number) => Promise<void> = delay;

const origin = new URL(BASE);

if (
  process.env.BENCH_LOCAL !== "1" ||
  !["localhost", "127.0.0.1", "::1"].includes(origin.hostname) ||
  !/^(?<database>neondb|catalyst_e2e_[a-z\d_]+)$/u.test(DATABASE)
) {
  throw new Error(
    "Use BENCH_LOCAL=1 with localhost and a local Docker database name."
  );
}

const cookie = await login("admin");

const transactions = () => {
  const result = spawnSync("docker", [
    "exec",
    "catalyst-v2-postgres",
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-tAc",
    `select xact_commit + xact_rollback from pg_stat_database where datname = '${DATABASE}'`,
  ]);

  if (result.exitCode !== 0) {
    throw new Error(result.stderr.toString());
  }

  return Number(result.stdout.toString().trim());
};

interface Sample {
  bytes: number;
  elapsed: number;
  status: number;
}

const get = (path: string) => async () => {
  const started = performance.now();

  const response = await fetch(`${BASE}${path}`, {
    headers: { cookie },
    redirect: "manual",
  });

  const body = await response.arrayBuffer();

  return {
    bytes: body.byteLength,
    elapsed: performance.now() - started,
    status: response.status,
  };
};

const measure = async (label: string, call: () => Promise<Sample>) => {
  for (let index = 0; index < 2; index += 1) {
    await call();
  }

  await sleep(1500);
  const before = transactions();
  const samples: Sample[] = [];

  for (let index = 0; index < 12; index += 1) {
    samples.push(await call());
  }

  await sleep(1500);
  const latency = stats(samples.map((sample) => sample.elapsed));
  console.log(
    JSON.stringify({
      bytes: stats(samples.map((sample) => sample.bytes)).p50,
      label,
      n: latency.n,
      p50: latency.p50.toFixed(1),
      p95: latency.p95.toFixed(1),
      statuses: [...new Set(samples.map((sample) => sample.status))],
      transactions: Number(
        ((transactions() - before) / samples.length).toFixed(1)
      ),
    })
  );
};

for (const [label, path] of [
  ["matrix default", "/admin/permissions"],
  ["matrix resource group", "/admin/permissions?view=resource:account"],
  ["matrix role group", "/admin/permissions?view=role:admin"],
] as const) {
  await measure(label, get(path));
}
