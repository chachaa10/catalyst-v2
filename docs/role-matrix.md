# Role matrix

This page defines access for the five roles. Read [Architecture](architecture.md) first.

## Scope terms

- `Own` means a record owned by the actor.
- `Member` means a record of a company with active membership for the actor.
- `Assigned` means a record assigned to the actor.
- `Cohort` means students in a program or a cohort assigned to the adviser.
- `All` means any record.
- `None` means no access.

## Matrix

| Capability | Student | Employer | Auditor | Adviser | Admin |
| --- | --- | --- | --- | --- | --- |
| Own profile | Own | Own | Own | Own | All |
| Company profile | None | Member | Assigned read | Cohort read | All |
| Verification documents | None | Member submit | Assigned review | Cohort read | All |
| Accreditation decision | None | None | Assigned | None | All |
| Internship posting | Published read | Member manage | Assigned read | Cohort read | All |
| Application | Own | Member | None | Cohort read | All |
| Interview | Own | Member | None | Cohort read | All |
| Offer | Own respond | Member manage | None | Cohort read | All |
| Placement | Own read | Member read | None | Assigned manage | All |
| Time entry | Own create | Member approve | None | Assigned approve | All |
| Journal | Own | Member comment | None | Assigned comment | All |
| Evaluation | Own read | Member submit | None | Assigned submit | All |
| Completion | None | Member confirm | None | Assigned confirm | All |
| Reports | Own progress | Company funnel | Company compliance | Cohort | Global |
| Audit event | None | None | Assigned case | Cohort | All |
| Role assignment | None | None | None | None | All |

## Role rules

1. Read the role from the session. Do not read it from a form.
2. Resolve `studentId` from `userId`. Do not accept it from the client.
3. Check active company membership for each employer query.
4. Check case assignment for each auditor query.
5. Check placement assignment for each adviser query.
6. Give admin global scope.
7. Record a reason for each admin override.
8. Check the role in the use case and in the query.
9. Deny by default.
10. Write an audit row for each denied action.

## Multiple roles

A user can hold more than one role. The database stores each role assignment.

The session carries one active role. A role switcher appears when the user holds more than one role. The server checks the active role on each request.

Do not merge two roles into one account with shared data. Each role has its own profile and scope.

## Route guards

| Route group           | Allowed role            |
| --------------------- | ----------------------- |
| `(public)`            | Guest and authenticated |
| `(auth)`              | Guest                   |
| `(student)/student`   | Student                 |
| `(employer)/employer` | Employer                |
| `(auditor)/auditor`   | Auditor                 |
| `(adviser)/adviser`   | Adviser                 |
| `(admin)/admin`       | Admin                   |

The root `+layout.server.ts` resolves the actor. A group `+layout.server.ts` rejects a wrong role.

`/dashboard` redirects each actor to the home page of the active role. The UI hides controls for a missing permission. The UI is not a security boundary.

## Role-specific rules

### Student

- Apply only when enrolled and in the correct year level.
- Apply only when no active placement exists.
- Withdraw an application before you accept the offer.
- Read only own documents and evaluations.

### Employer

- Act only inside an active company membership.
- Publish a posting only when the company holds a valid verification.
- See only applications for own postings.
- Approve hours only for own placements.

### Company auditor

- See only assigned cases.
- Decide only an assigned case.
- Do not edit company data.
- Do not see student grades or journals.

### OJT adviser

- See only assigned students and placements.
- Approve hours after the company supervisor.
- Confirm completion after the minimum hours and evaluation.
- Do not edit company data.

### Admin

- Manage accounts and role assignments.
- Manage programs, terms, and MOA records.
- Override a decision only with a reason.
- Use MFA for each admin session.
- Read the audit trail.
