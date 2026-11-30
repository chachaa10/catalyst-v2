# Performance benchmarks

Measurements for the fetch and write paths of the app. Run them again after a
change to see what moved.

## 1. What the app fetches with

Every screen reads through a SvelteKit `load` function and writes through a
form action. The oRPC client and the TanStack Query provider exist in
[apps/web/src/lib/orpc.ts](../apps/web/src/lib/orpc.ts) and
[apps/web/src/routes/+layout.svelte](../apps/web/src/routes/+layout.svelte),
and no route calls them. The numbers below therefore describe SSR and form
actions, with the oRPC transport measured on its own.

## 2. How to run

Prerequisites: the Docker database, a seeded dev database, and a dev server on
port 5173.

```sh
bun run dev
```

Then, from the repo root:

```sh
bun performance-benchmarks/scripts/fetches.ts
bun performance-benchmarks/scripts/orpc.ts
bun performance-benchmarks/scripts/use-cases.ts
BENCH_WRITES=1 bun performance-benchmarks/scripts/mutations.ts
```

`orpc.ts` resets the `rate_limit` rows between phases, because `/rpc` allows
100 requests per minute per user. Page requests are not limited, so `fetches.ts`
does not touch that table. `mutations.ts` refuses to run without `BENCH_WRITES=1`
and restores the rows it changes.

Environment overrides: `BENCH_BASE`, `BENCH_DATABASE`, `BENCH_PASSWORD`.

## 3. Results

Local dev server, warm requests, one process, local Docker Postgres. These are
relative numbers. A production build removes the dev transport cost.

### 3.1 Page loads

37 routes across five roles. Latency in milliseconds, size of the HTML
response, and database queries per load. `Spread` is the gap between two
repeated measurements of that count. A large spread means the database was busy
and the count is rough.

| Role | Path | p50 | p95 | KB | Queries | Spread |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| admin | /admin | 88.9 | 113.1 | 281 | 84 | 51 |
| admin | /admin/staff | 77.9 | 101.7 | 305 | 59 | 15 |
| admin | /admin/students | 76.5 | 147.0 | 374 | 32 | 9 |
| admin | /admin/terms | 70.8 | 83.6 | 281 | 44 | 29 |
| admin | /admin/holidays | 63.4 | 88.9 | 259 | 23 | 0 |
| admin | /admin/permissions | 978.8 | 1207.9 | 7377 | 22 | 0 |
| admin | /admin/section-courses | 70.0 | 76.3 | 302 | 30 | 1 |
| admin | /admin/data-requests | 71.2 | 114.3 | 279 | 26 | 1 |
| admin | /admin/companies | 56.9 | 79.8 | 285 | 19 | 1 |
| admin | /admin/placements | 68.2 | 126.3 | 300 | 28 | 1 |
| admin | /admin/verification | 56.5 | 70.1 | 302 | 20 | 1 |
| admin | /admin/reports | 70.0 | 218.3 | 276 | 32 | 0 |
| adviser | /adviser | 46.8 | 60.8 | 243 | 47 | 6 |
| adviser | /adviser/reviews | 44.9 | 51.2 | 239 | 111 | 97 |
| adviser | /adviser/war | 65.3 | 137.8 | 233 | 33 | 9 |
| adviser | /adviser/templates | 47.5 | 71.2 | 242 | 57 | 63 |
| adviser | /adviser/sections | 41.3 | 79.7 | 231 | 20 | 0 |
| adviser | /adviser/programs | 43.3 | 92.0 | 282 | 15 | 0 |
| adviser | /adviser/placements | 45.9 | 66.2 | 237 | 60 | 55 |
| adviser | /adviser/announcements | 46.3 | 126.8 | 239 | 84 | 115 |
| auditor | /auditor | 66.4 | 184.9 | 239 | 20 | 1 |
| auditor | /auditor/queue | 48.3 | 57.9 | 235 | 20 | 1 |
| employer | /employer | 145.7 | 285.9 | 259 | 77 | 35 |
| employer | /employer/postings | 65.9 | 249.5 | 266 | 41 | 40 |
| employer | /employer/placements | 42.5 | 55.4 | 236 | 19 | 1 |
| employer | /employer/company | 52.3 | 68.2 | 259 | 42 | 9 |
| employer | /employer/applications | 57.1 | 199.8 | 255 | 22 | 28 |
| student | /student | 80.2 | 89.1 | 259 | 96 | 1 |
| student | /student/war | 57.9 | 78.1 | 251 | 44 | 10 |
| student | /student/templates | 57.3 | 157.7 | 252 | 23 | 1 |
| student | /student/records | 77.3 | 156.9 | 243 | 40 | 2 |
| student | /student/postings | 59.4 | 158.9 | 234 | 81 | 95 |
| student | /student/placement | 65.2 | 86.5 | 251 | 77 | 1 |
| student | /student/journal | 52.1 | 101.2 | 248 | 26 | 0 |
| student | /student/data-requests | 59.6 | 107.2 | 240 | 19 | 1 |
| student | /student/applications | 36.5 | 61.1 | 238 | 22 | 1 |

`/admin/permissions` is the outlier: 979 ms and 7.4 MB of HTML. The next
slowest page is 146 ms.

Under load at concurrency 8, `/admin` holds 13.8 requests per second with a p50
of 590 ms. `/admin/permissions` drops to 2.0 requests per second with a p50 of
8385 ms.

### 3.2 oRPC procedures

| Procedure | p50 | mean | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| healthCheck | 16.5 | 19.6 | 31.2 | 76.6 |
| postings.list | 22.6 | 22.6 | 24.9 | 28.1 |
| postings.read | 22.6 | 25.2 | 47.4 | 57.6 |
| reports.ojtAggregate | 22.7 | 22.7 | 25.2 | 28.4 |

Throughput with the counter cleared, four seconds per level:

| Procedure | Concurrency | Requests per second | p50 | p95 |
| --- | ---: | ---: | ---: | ---: |
| postings.list | 1 | 23.5 | 36 | 113 |
| postings.list | 8 | 40.8 | 199 | 279 |
| postings.list | 32 | 49.0 | 698 | 940 |
| postings.read | 1 | 22.8 | 28 | 120 |
| postings.read | 8 | 32.5 | 224 | 448 |
| postings.read | 32 | 46.0 | 778 | 983 |
| reports.ojtAggregate | 1 | 22.5 | 35 | 117 |
| reports.ojtAggregate | 8 | 42.3 | 197 | 232 |
| reports.ojtAggregate | 32 | 51.0 | 654 | 797 |

The shipped limit allows 100 requests in a minute per user. A burst of 130
health checks passed 100 and hit the first 429 at request 101, 1.89 seconds
into the run.

### 3.3 In-process breakdown

One run, warm, local database.

| Step | mean | p50 |
| --- | ---: | ---: |
| `select 1` | 0.7 | 0.7 |
| `posting.findFirst` | 1.1 | 1.1 |
| `posting.findMany` (50 rows) | 1.6 | 1.6 |
| `createAppLayer(db)` | 0.0 | 0.0 |
| `ManagedRuntime.make` and dispose | 0.1 | 0.1 |
| `getActor` | 3.3 | 3.0 |
| `getPosting` | 5.1 | 4.9 |
| `listPostings` | 5.6 | 5.6 |
| `readOjtAggregate` | 5.7 | 5.6 |
| `listPostings` with a runtime per call | 5.3 | 5.3 |
| `readOjtAggregate` with a runtime per call | 8.1 | 5.4 |

Every measured use case makes exactly two ORM calls: one grant read and one
data read. So the 5 to 6 ms of a use case is mostly two database round trips.

A health check with no database work costs 16.5 to 20.3 ms over HTTP. A use
case costs 5 to 6 ms in process. So roughly 15 ms of a warm dev request is
transport and middleware, not application work.

### 3.4 Mutations

| Mutation | mean | p50 | p95 |
| --- | ---: | ---: | ---: |
| Auth login | 140.6 | 119.4 | 212.8 |
| Holiday add | 75.0 | 77.7 | 93.5 |
| Holiday remove | 45.4 | 38.5 | 79.8 |
| Permission matrix save, 177 cells | 44.8 | 39.8 | 99.7 |
| Journal save, update | 34.1 | 34.1 | 48.4 |

Concurrent writes serialize in the single Node process:

| Load | Wall | p50 |
| --- | ---: | ---: |
| 8 concurrent holiday creates | 355 ms | 303.7 ms |
| 8 concurrent holiday deletes | 326 ms | 311.1 ms |
| 6 concurrent journal updates, same row | 218 ms | 210.8 ms |

## 4. Findings

1. `/admin/permissions` is a 10 times outlier. It renders the full
   role, resource, and action grid as interactive buttons: 850 table rows, 4250
   cell buttons, and 8524 divs. That comes to 7,377 KB of HTML, or 6.7 MB after
   dev comment removal, and 979 ms of server time. Split the grid by role or
   render one resource group at a time.
2. Fixed cost per page load is about 19 queries before any page data: the
   session read, the actor read, the role grants, and the permission set. Pages
   that chain many reads add up: `/student` reaches 96, `/admin` reaches 84,
   and `/adviser/reviews` reaches 111. Each use case is only two queries, so
   the count comes from the number of reads a page chains, not from per-row
   reads inside one use case.
3. `/rpc` allows 100 requests per minute per user in
   [packages/db/src/rate-limit.ts](../packages/db/src/rate-limit.ts). The oRPC
   client is unused today, so this limit costs nothing yet. A screen that
   starts fetching through oRPC reaches the limit at 1.7 requests per second.
4. The Effect runtime per call in
   [packages/core/src/transport/orpc/router.ts](../packages/core/src/transport/orpc/router.ts)
   is cheap. It costs about 0.1 ms next to 5 to 6 ms of use-case time. Leave
   it. Optimize the queries instead.
5. Every write is a full form action round trip with no optimistic update.
   Writes queue behind each other, so a burst of 8 writes takes 8 times the
   single write time. The heaviest single write measured is the holiday add at
   77.7 ms.
6. `reports.ojtAggregate` has the widest spread under load. Two runs gave 9.8
   and 22.5 requests per second at concurrency 1. Run that case alone before
   you tune it.

## 5. Limits of these results

- Numbers come from `vite dev`. Dev SSR costs about 15 to 19 ms per request
  and inflates the HTML with block comments. Run the same scripts against a
  production build before you promise a figure.
- The machine runs one Node process. Results depend on the host.
- The query count uses the Postgres transaction counter. The counter settles
  about a second late and a request can land in the next window, so
  `fetches.ts` discards a primer window and reports two later windows.
- Repeat runs vary. `/employer` read 58, 65, and 146 ms over three runs. Use
  the ranking, not a single figure. The 979 ms of `/admin/permissions` held
  within 10 percent across runs. Throughput moves more, because one process
  shares the CPU with the database and the test client: `postings.list` at
  concurrency 32 gave 34 and 49 requests per second on two runs.
- A query count is only as good as the idle database behind it. Rows with a
  spread above 20 in the page table are rough. Run `fetches.ts` again when no
  other client writes to the database.
- Only the admin account drives the admin routes. The other four roles use one
  seeded account each, so a page may show fewer rows than a real user sees.

## 6. Effect on the local database

`fetches.ts` and `use-cases.ts` only read.

`orpc.ts` deletes the `rate_limit` counter rows. That resets throttling and
changes nothing else.

`mutations.ts` creates and removes holiday rows and one journal entry. It saves
`role_permission` to a backup table and restores it, so a partial save cannot
leave the matrix changed. Audit rows from these writes stay in `audit_event`,
because the app wrote them. One full run added about 53 audit rows.
