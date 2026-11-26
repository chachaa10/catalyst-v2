# reporting module

The reporting module owns its data and its use cases. Read
`packages/core/src/modules/identity/README.md` for the slice anatomy.

## Layers

| Layer | File |
| --- | --- |
| Port | `application/ports/reporting-repository.ts` |
| Persistence | `persistence/prisma-reporting-repository.ts` |
| Use cases | `application/*.ts` |
| Contract | `reporting.contract.ts` |
| Public | `reporting.public.ts` |
| Layer | `reporting.layer.ts` |

## The Admin OJT totals

`readOjtAggregate` and `exportOjtAggregate` read one repository value, so a
screen cell and a CSV cell cannot drift. `ojtAggregateCsv(aggregate, now)` is a
pure function over the same value.

- The CSV holds one row for each program, one row for each term, then the total row.
- The cells hold whole counts and integer minutes. No student row, name, or file link.
- The filter holds a program, a term, and an OJT status. A null status means every
  placement. An unknown status answers a validation error.
  The status limits every count and every minute total.
- A filtered export adds the status to the file name, so two files never look alike.
- The Admin role holds both calls. Every other role answers forbidden.
- Each export writes one `report.export` audit row.
