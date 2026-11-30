/**
 * Mutation benchmark: the write paths behind form actions.
 *
 * This script writes to the local database and removes what it adds. It saves
 * the permission rows in a backup table and restores them at the end, so a
 * partial save cannot leave the matrix changed. Audit rows stay, because the
 * app writes them and they record a real write.
 *
 * The script refuses to run without BENCH_WRITES=1.
 *
 * Run from the repo root:
 *   BENCH_WRITES=1 bun performance-benchmarks/scripts/mutations.ts
 */
import {
  BASE,
  formatStats,
  login,
  ORIGIN,
  postForm,
  sql,
  stats,
} from "./lib.ts";

if (process.env.BENCH_WRITES !== "1") {
  console.log(
    "This script writes to the local database. Re-run with BENCH_WRITES=1."
  );
  process.exit(0);
}

const counts = () =>
  ["holiday", "journal_entry", "role_permission", "audit_event"]
    .map((table) => `${table}=${sql(`select count(*) from ${table}`)}`)
    .join(" ");

const admin = await login("admin");
const student = await login("student");

console.log(`before: ${counts()}\n`);

// 1. Bulk write. Repeat the current matrix so the write path runs, then put
// the stored rows back exactly as they were.
sql("drop table if exists bench_role_permission_backup");
sql(
  "create table bench_role_permission_backup as select * from role_permission"
);

const matrixHtml = await (
  await fetch(`${BASE}/admin/permissions`, {
    headers: { cookie: admin, ...ORIGIN },
  })
).text();
const cells = [
  ...matrixHtml.matchAll(/name="cells"\s+value="(?<value>[^"]+)"/gu),
].map((match) => match.groups?.value ?? "");

const permissionSamples: number[] = [];
let permissionStatus = 0;
for (let index = 0; index < 16; index += 1) {
  const result = await postForm("/admin/permissions", admin, { cells });
  permissionStatus = result.status;
  if (index > 2) {
    permissionSamples.push(result.elapsed);
  }
  if (result.status !== 200) {
    console.log(`permission save failed ${result.status}: ${result.text}`);
    break;
  }
}
console.log(
  `${formatStats(`permissions save (${cells.length} cells)`, stats(permissionSamples))}  status=${permissionStatus}`
);

sql("truncate role_permission");
sql("insert into role_permission select * from bench_role_permission_backup");
sql("drop table bench_role_permission_backup");

// 2. Create and delete a holiday.
const termId = sql('select id from term order by "startsAt" desc limit 1');
const addSamples: number[] = [];
const removeSamples: number[] = [];
const createdIds: string[] = [];

for (let index = 0; index < 10; index += 1) {
  const name = `Bench holiday ${index}`;
  const date = `2026-11-${String(10 + index).padStart(2, "0")}`;
  const result = await postForm("/admin/holidays?/add", admin, {
    date,
    name,
    termId,
  });
  if (result.status !== 200) {
    console.log(`holiday add failed ${result.status}: ${result.text}`);
    break;
  }
  const id = sql(`select id from holiday where name = '${name}' limit 1`);
  if (id.length > 0) {
    createdIds.push(id);
  }
  if (index > 1) {
    addSamples.push(result.elapsed);
  }
}

for (const id of createdIds) {
  const result = await postForm("/admin/holidays?/remove", admin, { id });
  removeSamples.push(result.elapsed);
}

console.log(formatStats("holiday add (create)", stats(addSamples)));
console.log(formatStats("holiday remove (delete)", stats(removeSamples)));

// 3. Create one journal note, update it, then delete it.
const create = await postForm("/student/journal?/save", student, {
  body: "Bench note.",
  entryDate: "2026-11-20",
  entryId: "",
});
const entryId = sql(
  "select id from journal_entry where body = 'Bench note.' limit 1"
);

const updateSamples: number[] = [];
for (let index = 0; index < 10; index += 1) {
  const result = await postForm("/student/journal?/save", student, {
    body: `Bench note ${index}.`,
    entryDate: "2026-11-20",
    entryId,
  });
  if (index > 1) {
    updateSamples.push(result.elapsed);
  }
}
console.log(
  `${formatStats("journal save (update)", stats(updateSamples))}  create=${create.status}`
);

if (entryId.length > 0) {
  const result = await postForm("/student/journal?/delete", student, {
    entryId,
  });
  console.log(`journal delete status=${result.status}`);
}

// 4. Auth write. Each call creates a session row.
const authSamples: number[] = [];
for (let index = 0; index < 6; index += 1) {
  const started = performance.now();
  const response = await fetch(`${BASE}/api/login`, {
    body: JSON.stringify({
      identifier: "catalyst.jobportal@gmail.com",
      password: process.env.BENCH_PASSWORD ?? "Qwert1234",
    }),
    headers: { "content-type": "application/json", ...ORIGIN },
    method: "POST",
  });
  await response.text();
  if (index > 1) {
    authSamples.push(performance.now() - started);
  }
}
console.log(formatStats("auth login (session write)", stats(authSamples)));

// 5. Concurrent writes serialize in one Node process.
const concurrent = async (
  label: string,
  tasks: (() => Promise<{ elapsed: number; status: number }>)[]
) => {
  const started = performance.now();
  const results = await Promise.all(tasks.map((task) => task()));
  const latencies = results.map((result) => result.elapsed);
  console.log(
    `${formatStats(label, stats(latencies))}  wall=${(performance.now() - started).toFixed(0)}ms  non-200=${results.filter((result) => result.status !== 200).length}`
  );
};

const concurrentTermId = sql(
  'select id from term order by "startsAt" desc limit 1'
);

await concurrent(
  "8 concurrent holiday adds",
  Array.from(
    { length: 8 },
    (_, index) => () =>
      postForm("/admin/holidays?/add", admin, {
        date: `2026-10-${String(10 + index).padStart(2, "0")}`,
        name: `Bench concurrent ${index}`,
        termId: concurrentTermId,
      })
  )
);

// Cleanup. The delete actions run first so the audit trail stays honest.
for (const id of sql(
  "select coalesce(string_agg(id, ' '), '') from holiday where name like 'Bench %'"
)
  .split(" ")
  .filter((value) => value.length > 0)) {
  await postForm("/admin/holidays?/remove", admin, { id });
}
sql("delete from holiday where name like 'Bench %'");
sql("delete from journal_entry where body like 'Bench note%'");

console.log(`\nafter: ${counts()}`);
