/**
 * Fetch benchmark: every role's SSR page loads.
 *
 * Reports latency, response size, and database queries per page load. The
 * query count comes from the Postgres transaction counter. It needs a one
 * second settle time before the read.
 *
 * Run from the repo root:
 *   bun performance-benchmarks/scripts/fetches.ts
 */
import type { Role } from "./lib.ts";
import {
  BASE,
  DATABASE,
  login,
  ORIGIN,
  sequential,
  sql,
  stats,
} from "./lib.ts";

const ROUTES: Record<Role, string[]> = {
  admin: [
    "/admin",
    "/admin/staff",
    "/admin/students",
    "/admin/terms",
    "/admin/holidays",
    "/admin/permissions",
    "/admin/section-courses",
    "/admin/data-requests",
    "/admin/companies",
    "/admin/placements",
    "/admin/verification",
    "/admin/reports",
  ],
  adviser: [
    "/adviser",
    "/adviser/reviews",
    "/adviser/war",
    "/adviser/templates",
    "/adviser/sections",
    "/adviser/programs",
    "/adviser/placements",
    "/adviser/announcements",
  ],
  auditor: ["/auditor", "/auditor/queue"],
  employer: [
    "/employer",
    "/employer/postings",
    "/employer/placements",
    "/employer/company",
    "/employer/applications",
  ],
  student: [
    "/student",
    "/student/war",
    "/student/templates",
    "/student/records",
    "/student/postings",
    "/student/placement",
    "/student/journal",
    "/student/data-requests",
    "/student/applications",
  ],
};

const transactions = () =>
  Number(
    sql(
      `select xact_commit + xact_rollback from pg_stat_database where datname = '${DATABASE}'`
    )
  );

interface Row {
  spread: number;
  path: string;
  p50: number;
  queries: number;
  sizeKb: number;
  status: number;
}

const load = async (path: string, cookie: string) => {
  const response = await fetch(`${BASE}${path}`, {
    headers: { cookie, ...ORIGIN },
    redirect: "manual",
  });
  const bytes = (await response.arrayBuffer()).byteLength;
  return { bytes, status: response.status };
};

/**
 * Count the transactions of one page load.
 *
 * The Postgres counter settles about a second late, so each window waits
 * before it reads. The request before the window also lands in the counter
 * late, so the first window is a primer. Two further windows agree to within a
 * few transactions when the database is quiet. The result reports their mean
 * and their spread, so a busy database shows up as a wide spread.
 */
const countOnce = async (path: string, cookie: string) => {
  await Bun.sleep(1500);
  const before = transactions();
  await load(path, cookie);
  await Bun.sleep(1500);
  return transactions() - before;
};

const measure = async (path: string, cookie: string) => {
  await countOnce(path, cookie);
  const first = await countOnce(path, cookie);
  const second = await countOnce(path, cookie);

  return {
    queries: Math.round((first + second) / 2),
    spread: Math.abs(first - second),
  };
};

const rows: Row[] = [];

console.log("role\tpath\tstatus\tp50\tmean\tp95\tKB\tqueries\tspread");

for (const role of Object.keys(ROUTES) as Role[]) {
  const cookie = await login(role);

  for (const path of ROUTES[role]) {
    let status = 0;
    let bytes = 0;
    const samples = await sequential(
      async () => {
        const started = performance.now();
        const result = await load(path, cookie);
        status = result.status;
        bytes = result.bytes;
        return performance.now() - started;
      },
      { samples: 9, warmup: 2 }
    );
    const summary = stats(samples);

    const counted =
      status === 200 ? await measure(path, cookie) : { queries: 0, spread: 0 };

    rows.push({
      spread: counted.spread,
      path,
      p50: summary.p50,
      queries: counted.queries,
      sizeKb: Math.round(bytes / 1024),
      status,
    });
    console.log(
      `${role}\t${path}\t${status}\t${summary.p50.toFixed(1)}\t${summary.mean.toFixed(1)}\t${summary.p95.toFixed(1)}\t${Math.round(bytes / 1024)}\t${counted.queries}\t${counted.spread}`
    );
  }
}

console.log("\n-- slowest by p50 --");
for (const row of rows.toSorted((a, b) => b.p50 - a.p50).slice(0, 8)) {
  console.log(
    `${row.path.padEnd(26)} ${row.p50.toFixed(0).padStart(5)}ms  ${String(row.sizeKb).padStart(5)}KB  ${String(row.queries).padStart(3)} queries`
  );
}

console.log("\n-- most queries --");
for (const row of rows.toSorted((a, b) => b.queries - a.queries).slice(0, 8)) {
  console.log(
    `${row.path.padEnd(26)} ${String(row.queries).padStart(3)} queries  ${row.p50.toFixed(0)}ms`
  );
}
