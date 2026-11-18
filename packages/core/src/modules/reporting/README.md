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
