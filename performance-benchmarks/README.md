# Performance benchmarks

Run these scripts after a change that affects page reads, mutations, query scope, or permissions. Do not treat an old result as a current baseline.

## Run

Prerequisites: local Docker Postgres, a seeded database, and a dev server on port 5173.

```sh
bun run dev
bun performance-benchmarks/scripts/fetches.ts
bun performance-benchmarks/scripts/use-cases.ts
BENCH_WRITES=1 bun performance-benchmarks/scripts/mutations.ts
```

`mutations.ts` refuses to run without `BENCH_WRITES=1`. It restores changed rows but leaves the audit rows it writes. Use a disposable database. Overrides: `BENCH_BASE`, `BENCH_DATABASE`, `BENCH_PASSWORD`.

## Read a result

- These scripts measure a local dev server and one Node process. Dev SSR adds cost and block comments to every response. They are relative measurements, not production figures. Repeat a comparison on production builds with the same seeded database, sample count, warm-up, p50, p95, response size, and transaction count.
- Query counts come from Postgres transaction counters. They settle late, so a primer window is discarded. A row with a large spread between two windows is unreliable.
- Load one role at a time with realistic record counts. One seeded account per role does not prove how a busy user's page behaves.
- Do not rely on single runs. Measure variance, especially for throughput, which shares a process with the database and test client.
- The previous production comparison ran against a local Docker database, not a hosted preview. A 2026 Neon branch check confirmed pooled reads and direct migrations on an isolated branch; it did not verify Vercel preview environment injection. The hosted Neon endpoint was not a Vercel preview.

Keep the scripts and this method. Delete old numbers instead of carrying them forward.
