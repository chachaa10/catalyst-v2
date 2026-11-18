# students module

The students module owns its data and its use cases. Read
`packages/core/src/modules/identity/README.md` for the slice anatomy.

## Layers

| Layer | File |
| --- | --- |
| Port | `application/ports/students-repository.ts` |
| Persistence | `persistence/prisma-students-repository.ts` |
| Use cases | `application/*.ts` |
| Contract | `students.contract.ts` |
| Public | `students.public.ts` |
| Layer | `students.layer.ts` |
