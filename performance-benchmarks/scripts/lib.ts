import { spawnSync } from "node:child_process";

export const BASE = process.env.BENCH_BASE ?? "http://localhost:5173";
export const ORIGIN = { origin: BASE };
export const DATABASE = process.env.BENCH_DATABASE ?? "neondb";
export const PASSWORD = process.env.BENCH_PASSWORD ?? "Qwert1234";

export const ACCOUNTS = {
  admin: "catalyst.jobportal@gmail.com",
  adviser: "daniel.bautista@lcc.edu.ph",
  auditor: "carmen.aquino@lcc.edu.ph",
  employer: "antonio.reyes@metrocarehealth.ph",
  student: "maria.santos@lcc.edu.ph",
} as const;

export type Role = keyof typeof ACCOUNTS;

export const sql = (statement: string) => {
  const result = spawnSync("docker", [
    "exec",
    "catalyst-v2-postgres",
    "psql",
    "-U",
    "postgres",
    "-d",
    DATABASE,
    "-tAc",
    statement,
  ]);

  if (result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr.toString());
  }

  return result.stdout.toString().trim();
};

export const login = async (role: Role) => {
  const response = await fetch(`${BASE}/api/login`, {
    body: JSON.stringify({
      identifier: ACCOUNTS[role],
      password: PASSWORD,
    }),
    headers: { "content-type": "application/json", ...ORIGIN },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`login for ${role} failed with ${response.status}`);
  }

  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  await response.arrayBuffer();

  return cookie;
};

export interface Stats {
  max: number;
  mean: number;
  min: number;
  n: number;
  p50: number;
  p95: number;
  p99: number;
}

const percentile = (sorted: number[], point: number) =>
  sorted[
    Math.min(sorted.length - 1, Math.floor((point / 100) * sorted.length))
  ] ?? 0;

export const stats = (samples: number[]) => {
  const sorted = samples.toSorted((a, b) => a - b);
  const total = sorted.reduce((sum, value) => sum + value, 0);

  return {
    max: sorted.at(-1) ?? 0,
    mean: total / (sorted.length || 1),
    min: sorted[0] ?? 0,
    n: sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
  };
};

export const formatStats = (label: string, value: Stats) =>
  [
    label.padEnd(30),
    `n=${String(value.n).padStart(3)}`,
    `mean=${value.mean.toFixed(1).padStart(7)}ms`,
    `p50=${value.p50.toFixed(1).padStart(7)}ms`,
    `p95=${value.p95.toFixed(1).padStart(7)}ms`,
    `p99=${value.p99.toFixed(1).padStart(7)}ms`,
    `max=${value.max.toFixed(1).padStart(7)}ms`,
  ].join("  ");

export const timed = async <A>(call: () => Promise<A>) => {
  const started = performance.now();
  await call();

  return performance.now() - started;
};

export const sequential = async (
  call: () => Promise<number>,
  options: { samples: number; warmup?: number }
) => {
  const warmup = options.warmup ?? 5;

  for (let index = 0; index < warmup; index += 1) {
    await call();
  }

  const samples: number[] = [];

  for (let index = 0; index < options.samples; index += 1) {
    samples.push(await call());
  }

  return samples;
};

export const postForm = async (
  path: string,
  cookie: string,
  fields: Record<string, string | string[]>
) => {
  const body = new URLSearchParams();

  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        body.append(key, item);
      }
    } else {
      body.append(key, value);
    }
  }

  const started = performance.now();

  const response = await fetch(`${BASE}${path}`, {
    body,
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
      cookie,
      "x-sveltekit-action": "true",
      ...ORIGIN,
    },
    method: "POST",
  });

  const text = await response.text();

  return {
    elapsed: performance.now() - started,
    status: response.status,
    text,
  };
};
