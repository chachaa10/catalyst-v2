# notifications module

The notifications module owns its data and its use cases. Read
`packages/core/src/modules/identity/README.md` for the slice anatomy.

## Layers

| Layer | File |
| --- | --- |
| Port | `application/ports/notifications-repository.ts` |
| Persistence | `persistence/prisma-notifications-repository.ts` |
| Use cases | `application/*.ts` |
| Contract | `notifications.contract.ts` |
| Public | `notifications.public.ts` |
| Layer | `notifications.layer.ts` |
