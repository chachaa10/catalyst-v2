# Permission matrix benchmark

This records shared local development-server before and after numbers for issue
#52. They are diagnostic evidence only, not production performance evidence. Run
`BENCH_LOCAL=1 bun performance-benchmarks/scripts/permissions-baseline.ts`
against the local dev server and local Docker Postgres. The script signs in as
the seeded admin, warms the route twice, waits for the database counters, and
takes 12 sequential samples. It never writes.

The dev server was shared with other agents during this run. The absolute
latencies are higher than the quiet figures in
[performance-benchmarks/README.md](performance-benchmarks/README.md). The table
shows local development measurements from the same script and machine. It does
not establish production performance or a reliable before-and-after effect.
The production-build comparison remains blocked. See the open production gate
in [GOAL.md](GOAL.md#6-improve-data-fetching-mutations-and-caching).

## Page loads

Bytes are the median HTML response size. p50 and p95 are milliseconds.
Transactions are the median number of Postgres commits and rollbacks per load.

| Path | Run | Bytes | p50 | p95 | Transactions |
| --- | --- | ---: | ---: | ---: | ---: |
| `/admin/permissions` | before | 7,554,122 | 3,765.2 | 5,618.1 | 20.3 |
| `/admin/permissions` | after | 427,794 | 185.5 | 271.0 | 12.3 |
| `?view=resource:account` | before | 7,554,122 | 4,433.0 | 5,530.3 | 20.2 |
| `?view=resource:account` | after | 427,794 | 126.4 | 604.9 | 17.7 |
| `?view=role:admin` | before | 7,554,122 | 3,434.5 | 4,288.6 | 21.3 |
| `?view=role:admin` | after | 1,255,001 | 225.2 | 752.6 | 19.3 |

In this shared development run, the default view loaded one resource group. It
rendered 125 cells instead of 4,250. The observed response was 94.3% smaller.
The observed p50 and p95 were 95.1% and 95.2% lower. Treat these as run-specific
observations, not reliable effect estimates. A role group rendered 825 cells.
Its response was 83.4% smaller, and its observed p50 was 93.4% lower.

The earlier local development baseline in the benchmark README records 7,377
KB, 978.8 ms p50, and 1,207.9 ms p95 for this route. These measurements are
also local development data, not production evidence.

## Mutations and cache calls

The first render comes from SvelteKit `load`. Interactive reads use TanStack
Query keyed by user, role, assignment, and group. The endpoint returns
`private, no-store`. A write cancels and snapshots the group query, applies an
optimistic cell change, then reconciles from the action result. A confirmed
change invalidates only that group key. An unchanged answer reconciles back to
the stored value and keeps the old `updatedAt`, so it causes no refetch. A
failure rolls back to the snapshot. Writes to one group are single-flight.

Checks against the local dev database:

- A no-op save returned `status: "unchanged"` and added zero `permission.update`
  audit rows.
- A real save followed by its restore added two audit rows, one for each change.
  The `role_permission` deviations returned to the starting count.
- A cell from another group returned HTTP 400. The server applies only cells in
  the selected group and saves the full matrix, so other roles and resources
  keep their stored grants.
- The browser e2e test records `/admin/permissions/group` requests. The
  optimistic change shows before any request. The confirmed change makes one
  request. An unchanged answer and a failed save make no new request.

Write latency was not re-measured here. The earlier benchmark records 44.8 ms
p50 and 99.7 ms p95 for a full 177-cell save. The new save sends one group and
still writes the full matrix in one transaction, so write cost is bounded by
the transaction rather than the form size. Run write benchmarks only against
disposable test data.
