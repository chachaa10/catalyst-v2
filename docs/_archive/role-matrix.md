# Role matrix

This page defines access for the five roles. Read [Architecture](architecture.md) first. Read [Requirements](requirements.md) for the requirement IDs.

## Scope terms

- `Own` means a record owned by the actor.
- `Member` means a record of a company with active membership for the actor.
- `Assigned` means a record assigned to the actor.
- `Section course` means students in a section course assigned to the adviser.
- `All` means any record.
- `None` means no access.

## Matrix

| Capability | Student | Employer | Auditor | Adviser | Admin |
| --- | --- | --- | --- | --- | --- |
| Own profile | Own | Own | Own | Own | All |
| Company profile | None | Member | Assigned read | Section course read | All |
| Company membership | None | Own request | None | None | All |
| Verification documents | None | Member submit | Assigned review | Section course read | All |
| Accreditation decision | None | None | Assigned | None | All |
| Internship posting | Published read | Member manage | Assigned read | Section course read | All |
| Application | Own | Member | None | Section course read | All |
| Interview | Own | Member | None | Section course read | All |
| Offer | Own respond | Member manage | None | Section course read | All |
| Placement | Own read | Member read | None | Assigned manage | All |
| Time entry | Own create | Member approve | None | Assigned read | All |
| Weekly report | Own create | Member comment | None | Assigned approve | All |
| Evaluation | Own read | Member submit | None | Assigned submit | All |
| Completion | None | Member confirm | None | Assigned confirm | All |
| Reports | Own progress | Company engagement | Accreditation and compliance | Adviser workload | Global |
| Audit event | None | None | Assigned case | Section course | All |
| Data subject request | Own create | None | None | None | All |
| Archive | None | None | None | None | All |
| Permission matrix | None | None | None | None | All |
| Term, section, and section course | None | None | None | Section course read | All |
| Role assignment | None | None | None | None | All |

Journal is out of scope for the first release.

## Role rules

1. Read the role from the session. Do not read it from a form.
2. Resolve `studentId` from `userId`. Do not accept it from the client.
3. Check active company membership for each employer query.
4. Check case assignment for each auditor query.
5. Check section course and placement assignment for each adviser query.
6. Give admin global scope.
7. Record a reason for each admin override.
8. Check the role in the use case and in the query.
9. Check the permission in the use case and in the query.
10. Deny by default.
11. Write an audit row for each denied action.

## One role per account

A user holds one role. A person with two roles needs two accounts. The database stores one active role assignment per user. A partial unique index enforces this rule. The schema does not hold the index yet.

The session carries that role. The UI shows no role switcher. Do not merge two roles into one account.

## Permission matrix

The first release holds five fixed roles. The admin edits the permission matrix per role, resource, and action. The server checks the permission in the use case and the query. The UI hides controls for a missing permission. The UI is not a security boundary. The audit log records each permission change.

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

`/dashboard` redirects each actor to the home page of the role. The UI hides controls for a missing permission. The UI is not a security boundary.

## Role-specific rules

### Student

- Apply only when enrolled and in the correct year level.
- Apply only when no active placement exists.
- Withdraw an application before you accept the offer.
- Read only own documents and evaluations.
- Submit a data subject request in the platform.

### Employer

- Act only inside an active company membership.
- Publish a posting only when the admin approved the company and did not suspend it. The company needs a valid accreditation and a valid MOA.
- See only applications for own postings.
- Approve each time entry for own placements.
- Comment on the weekly report. Do not approve it.
- Confirm completion after the two evaluations.

### Company auditor

- See only assigned cases.
- Decide only an assigned case.
- Check the MOA at accreditation.
- Do not edit company data.
- Do not see student grades.

### OJT adviser

- See only assigned section courses, students, and placements.
- Approve the weekly report after the employer comments.
- Submit one evaluation.
- Confirm completion after the employer confirmation.
- Do not edit company data.

### Admin

- Manage student, auditor, and adviser accounts through separate interfaces.
- Create two named admin accounts with a one-time CLI bootstrap. Each admin changes the first password. Do not use a shared role account.
- Create terms, sections, and section courses.
- Keep only one active term at a time.
- Assign one adviser to each section course. Reassign a section course to another adviser for new placements.
- A section holds many section courses. A section course holds many students. An adviser holds many section courses.
- Manage permissions.
- Approve company accounts and company memberships. Suspend a company with a reason. Reinstate it when the issue clears.
- Manage MOA records.
- Override a decision only with a reason.
- Reopen a verification case. The case returns to submitted.
- The first release uses password sign-in. MFA comes later.
- Read the audit trail.
- Read the archive.
- The admin cannot create a new role.
- The admin cannot edit the program or course lists in the first release.
