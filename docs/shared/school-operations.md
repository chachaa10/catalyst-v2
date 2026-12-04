# School operations

The Admin owns school setup, staff access, and exceptions. Routine Admin reporting is aggregate only. It does not grant access to student OJT files or decisions. Use named accounts for access recovery. A person with two roles uses two accounts (ADR-009).

Stage roster intake before account creation. Let valid rows proceed and give the operator a way to correct invalid rows. Do not use re-import to move a student with a live placement. Closing a term stops new work for that term without ending OJT already in progress. Changing a roster or adviser assignment is not the same as handing over a live placement. Use a reasoned handover with history and transfer the old adviser's access at the handover.

Archived school records stay available for authorized historical reads. Do not confuse retention archiving with reversible academic setup actions. Confirm retention and any automated schedule with the school and its DPO before real records enter the system.

Source: [student import](../../packages/core/src/modules/students/application/student-import.ts), [placement handover](../../packages/core/src/modules/placements/application/reassign-placement.ts), [aggregate report](../../packages/core/src/modules/reporting/application/ojt-aggregate.ts), and [retention](../../packages/core/src/modules/reporting/application/retention.ts).
