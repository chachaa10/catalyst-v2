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

## Student decision notices

A decision on an OJT record queues one notice inside the same transaction as the
decision. The business module resolves the student account of the placement and
calls `appendNoticeOutbox` with the payload from `studentNoticeEvent`.

| Template | Decision | Variables |
| --- | --- | --- |
| `student_clearance_returned` | The adviser returns the folder | `reason`, `status` |
| `student_clearance_cleared` | The adviser clears the folder | `status` |
| `student_war_recorded` | The adviser records the signed hours | `minutes`, `status`, `week` |
| `student_war_returned` | The adviser returns the signed WAR | `reason`, `status`, `week` |
| `student_narrative_accepted` | The adviser accepts the report | `status` |
| `student_narrative_returned` | The adviser returns the report | `reason`, `status` |
| `student_offer_expired` | The offer sweep expires an offer | `status` |

The subject names the record and the week only. The reason stays in the payload
variables for the in-app notice, so a mail body never holds the reason next to
personal data. The row holds no file and no ID number. A student record with no
account holds no notice.
