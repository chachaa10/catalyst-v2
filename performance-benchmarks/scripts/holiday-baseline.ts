import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

import { chromium } from "playwright";

import { BASE, DATABASE, login, postForm, sql, stats } from "./lib.ts";

if (
  process.env.BENCH_WRITES !== "1" ||
  !/^catalyst_e2e_bench50_[a-z\d_]+$/u.test(DATABASE) ||
  new URL(BASE).hostname !== "localhost"
) {
  throw new Error(
    "Use BENCH_WRITES=1 with a local issue 50 benchmark database."
  );
}

const admin = await login("admin");
const student = await login("student");
const adviser = await login("adviser");
const termId = sql(`select id from term where state = 'active' limit 1`);

const dates = sql(`select to_char(day, 'YYYY-MM-DD') from term t
  cross join lateral generate_series(t."startsAt", t."endsAt", interval '1 day') day
  where t.id = '${termId}' and not exists (
    select 1 from holiday h where h."termId" = t.id and h.date = day
  ) order by day limit 40`).split("\n");

if (!termId || dates.length < 40) {
  throw new Error(
    "The benchmark needs an active term with 40 unoccupied dates."
  );
}

const transactions = () => {
  const result = spawnSync(
    "docker",
    [
      "exec",
      "catalyst-v2-postgres",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-tAc",
      `select xact_commit + xact_rollback from pg_stat_database where datname = '${DATABASE}'`,
    ],
    { encoding: "utf-8" }
  );

  if (result.status !== 0) {
    throw new Error(result.stderr);
  }

  return Number(result.stdout.trim());
};

interface Sample {
  bytes: number;
  elapsed: number;
  status: number;
}

const measure = async (
  label: string,
  call: (index: number) => Promise<Sample>
) => {
  for (let index = 0; index < 2; index += 1) {
    await call(index);
  }

  await delay(1500);
  const before = transactions();
  const samples: Sample[] = [];

  for (let index = 2; index < 12; index += 1) {
    samples.push(await call(index));
  }

  await delay(1500);
  const latency = stats(samples.map((entry) => entry.elapsed));
  console.log(
    JSON.stringify({
      label,
      n: latency.n,
      p50: latency.p50.toFixed(1),
      p95: latency.p95.toFixed(1),
      bytes: stats(samples.map((entry) => entry.bytes)).p50,
      transactions: (transactions() - before) / samples.length,
      statuses: [...new Set(samples.map((entry) => entry.status))],
    })
  );
};

const get = (path: string, cookie: string) => async () => {
  const start = performance.now();

  const response = await fetch(`${BASE}${path}`, {
    headers: { cookie },
    redirect: "manual",
  });

  const body = await response.arrayBuffer();

  return {
    bytes: body.byteLength,
    elapsed: performance.now() - start,
    status: response.status,
  };
};

for (const [path, cookie] of [
  ["/admin/permissions", admin],
  ["/student", student],
  ["/admin", admin],
  ["/adviser/reviews", adviser],
  ["/admin/holidays", admin],
  ["/student/postings", student],
] as const) {
  await measure(path, get(path, cookie));
}

const add = async (action: string, date: string, name: string) =>
  await postForm(`/admin/holidays?/${action}`, admin, { date, name, termId });

const sample = ({
  elapsed,
  status,
  text,
}: Awaited<ReturnType<typeof postForm>>) => ({
  bytes: Buffer.byteLength(text),
  elapsed,
  status,
});

await measure("holiday add", async (index) =>
  sample(await add("add", dates[index], `Bench holiday ${index}`))
);

const ids = sql(
  `select id from holiday where "termId" = '${termId}' and name like 'Bench holiday %' order by date`
).split("\n");

await measure("holiday remove", async (index) =>
  sample(await postForm("/admin/holidays?/remove", admin, { id: ids[index] }))
);

for (const sameDate of [false, true]) {
  const started = performance.now();

  const results = await Promise.all(
    Array.from(
      { length: 8 },
      async (...[, index]) =>
        await add(
          "add",
          dates[sameDate ? 20 : 12 + index],
          sameDate ? "Bench competing" : `Bench concurrent ${index}`
        )
    )
  );

  const timings = stats(results.map((result) => result.elapsed));
  console.log(
    JSON.stringify({
      label: sameDate ? "8 competing identical adds" : "8 independent adds",
      p50: timings.p50.toFixed(1),
      p95: timings.p95.toFixed(1),
      wall: (performance.now() - started).toFixed(1),
      statuses: results.map((result) => result.status),
    })
  );
}

const browser = await chromium.launch();
const context = await browser.newContext();

const loginResponse = await context.request.post(`${BASE}/api/login`, {
  data: {
    identifier: "catalyst.jobportal@gmail.com",
    password: process.env.BENCH_PASSWORD ?? "Qwert1234",
  },
  headers: { origin: BASE },
});

if (!loginResponse.ok()) {
  await browser.close();
  throw new Error(`Browser sign-in failed: ${loginResponse.status()}`);
}

const page = await context.newPage();

await page.goto(`${BASE}/admin/holidays`);

const row = page.getByRole("row").filter({ hasText: "Bench concurrent 0" });
const calls: string[] = [];

page.on("request", (request) => {
  if (
    request.isNavigationRequest() ||
    ["fetch", "xhr"].includes(request.resourceType())
  ) {
    calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
  }
});

const action = page.waitForResponse(
  (response) =>
    response.request().method() === "POST" &&
    response.url().includes("?/remove")
);

await row.getByRole("button", { name: "Remove" }).click();

await (await action).finished();

await page.waitForLoadState("networkidle");

console.log(JSON.stringify({ label: "browser holiday remove", calls }));

await browser.close();
