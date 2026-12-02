# Production comparison for #49

This records the before/after comparison for the integrated release check.

## Conditions

- `before`: production build of `main`.
- `after`: production build of `spec/49-catalyst-modernization` at `b4a4d4e`.
- One disposable database on the local Docker Postgres container:
  `catalyst_e2e_spec49_bench`.
- The same seeded data and the same script served both builds. Each page had
  three warm requests, a counter settle window, and 20 measured requests.
- `BENCH_WRITES=1` was set only for the disposable database. The script restores
  the permission grant it changes.
- Command: `bun performance-benchmarks/scripts/production-comparison.ts before`
  and `... after` from the repository root, against ports 4180 and 4181.

These are production-style local builds, not hosted preview measurements.
Treat them as like-for-like evidence for the code change, not as production
traffic measurements.

## Page loads

p50 and p95 are milliseconds. `Bytes` is the median HTML response size.
`Xacts` is the median transaction count per request.

| Path | Variant | p50 | p95 | Bytes | Xacts |
| --- | --- | ---: | ---: | ---: | ---: |
| `/admin/permissions` | before | 693.1 | 936.8 | 7,295,235 | 18.1 |
| `/admin/permissions` | after | 41.0 | 47.0 | 152,925 | 3.5 |
| `/admin` | before | 45.8 | 86.1 | 69,330 | 55.8 |
| `/admin` | after | 46.2 | 110.3 | 69,389 | 59.4 |
| `/adviser/reviews` | before | 27.9 | 31.9 | 44,780 | 5.5 |
| `/adviser/reviews` | after | 30.3 | 35.3 | 45,627 | 8.0 |
| `/student` | before | 46.0 | 56.2 | 42,685 | 13.6 |
| `/student` | after | 34.4 | 42.8 | 43,107 | 9.1 |
| `/admin/terms` | before | 28.7 | 33.4 | 66,244 | 3.1 |
| `/admin/terms` | after | 26.3 | 34.4 | 66,185 | 3.1 |

The targeted permissions page improved sharply: p50 fell 94.1%, p95 fell
95.0%, HTML fell 97.9%, and transactions fell 80.7%. Student home also got
faster and used fewer transactions. Admin home p95 rose from 86.1 ms to
110.3 ms and adviser transactions rose from 5.5 to 8.0. Response size stayed
almost unchanged on those paths. These two movements need a repeat run before
we call them regressions. They are small absolute values and can move with a
shared host.

## Mutations

p50 and p95 are milliseconds. `Refresh` is the fetch that follows the action.

| Measure | before p50 | before p95 | after p50 | after p95 |
| --- | ---: | ---: | ---: | ---: |
| Permission action | 32.9 | 37.9 | 30.8 | 34.8 |
| Refresh after save | 627.9 | 1,031.9 | 21.9 | 26.0 |
| No-op action | 28.7 | 35.1 | 22.8 | 28.2 |
| Competing pair | 52.6 | 89.1 | 41.2 | 50.6 |

The action itself changed little. The large win comes from replacing the full
page refresh with a targeted group refresh. In 12 no-op saves, `before` wrote
12 audit rows and `after` wrote none. In 12 competing-write pairs, `before`
wrote 24 audit rows and `after` wrote 12. The after run passed the script's
assertions that each confirmed change is applied once.

## Result

The production comparison closes the benchmark evidence gap for the targeted
permissions read and write paths. The Admin home p95 and adviser transaction
count remain unresolved variance. Repeat the same script on a quiet host before
using those two numbers to claim a regression or an improvement.
