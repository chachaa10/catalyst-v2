# Admin Workflows and Status Flows

Role: Admin
Last updated: 2026-11-25
Status: Confirmed

See [ADM-D-038](decision-log.md#adm-d-038-school-setup-and-access) for the Admin scope. Use the [LCC OJT baseline](../shared/lcc-ojt-workflow.md) for student work.

## 1. Workflow index

| Workflow | Result |
| --- | --- |
| [ADM-WF-001](#adm-wf-001-term-setup-and-close) | The school sets up a term, rosters, and access. |
| [ADM-WF-002](#adm-wf-002-manage-recruitment-exceptions) | The Admin handles recruitment exceptions without deciding approvals. |
| [ADM-WF-003](#adm-wf-003-recover-staff-access-or-assignment) | A named staff member can act on the records assigned to them. |
| [ADM-WF-004](#adm-wf-004-read-the-admin-report) | The school sees totals without individual OJT progress. |

## 2. Workflows

### ADM-WF-001 Term setup and close

1. The Admin creates a planned term with its school dates.
2. The Admin creates sections for the programs and assigns an adviser to each section course.
3. The Admin imports the roster. A valid import creates student and enrollment records. It does not create accounts.
4. The Admin selects the students who need accounts and starts the invitation process.
5. The Admin activates the term. Catalyst blocks a second active term.
6. The Admin closes the term at its end. New postings, applications, and placements stop. Students who started can still record hours through their adviser and finish OJT.

A failed import row shows its reason without undoing the valid rows. A new import cannot move a student who has a live placement (ADM-D-029).

The Admin does not enter a program hours target. See [ADM-D-039](decision-log.md#adm-d-039-program-hours-target).

### ADM-WF-002 Manage recruitment exceptions

1. The Admin can assign an unclaimed Review Request to a Company Auditor. The auditor decides the request.
2. The Admin can suspend recruitment and record a reason. New recruiting stops. Catalyst cancels open applications and offers and tells the student why.
3. Live placements continue. An adviser can still review their OJT records.
4. The Admin can reinstate recruitment with a reason. Reinstatement does not approve the company or its representatives.

### ADM-WF-003 Recover staff access or assignment

1. The Admin invites or deactivates named staff accounts. Two active Admin accounts is the limit.
2. If an adviser leaves, the Admin assigns a new adviser. Move a live placement with a reason. Keep its submitted records and decision history.
3. The new adviser can continue the work. The old adviser loses access to the moved record.
4. If both Admins lose access, the school uses the setup command to recover one named Admin.

The Admin does not clear the student’s folder, record hours, or accept the final report while the adviser is absent.

### ADM-WF-004 Read the Admin report

1. The Admin selects a program, term, or OJT status.
2. Catalyst shows totals for that filter. The CSV shows the same totals.
3. The report does not show individual student progress or link to student files. The Admin uses the roster for account and enrollment work.

## 3. Term states

| State | Meaning |
| --- | --- |
| Planned | The Admin prepares sections, the roster, and adviser assignments. |
| Active | The term accepts new postings, applications, and placements. |
| Closed | New work stops. Students who started OJT can finish. |

Admin requests show their arrival dates. There is no Admin timer or late flag.
