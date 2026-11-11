# Role matrix

This page defines access for the five roles. Read [Architecture](architecture.md) first. Read [Requirements](requirements.md) for the requirement IDs.

## Scope terms

- `Own` means a record owned by the actor.
- `Member` means a record of a company with active membership for the actor.
- `Assigned` means a record assigned to the actor.
- `Section` means students in a section assigned to the adviser.
- `All` means any record.
- `None` means no access.

## Matrix

| Capability | Student | Employer | Auditor | Adviser | Admin |
| --- | --- | --- | --- | --- | --- |
| Own profile | Own | Own | Own | Own | All |
| Company profile | None | Member | Assigned read | Section read | All |
| Company membership | None | Own request | None | None | All |
| Verification documents | None | Member submit | Assigned review | Section read | All |
| Accreditation decision | None | None | Assigned | None | All |
| Internship posting | Published read | Member manage | Assigned read | Section read | All |
| Application | Own | Member | None | Section read | All |
| Interview | Own | Member | None | Section read | All |
| Offer | Own respond | Member manage | None | Section read | All |
| Placement | Own read | Member read | None | Assigned manage | All |
| Time entry | Own create | Member approve | None | Assigned read | All |
| Weekly report | Own create | Member comment | None | Assigned approve | All |
| Evaluation | Own read | Member submit | None | Assigned submit | All |
| Completion | None | Member confirm | None | Assigned confirm | All |
| Reports | Own progress | Company engagement | Accreditation and compliance | Adviser workload | Global |
| Audit event | None | None | Assigned case | Section | All |
| Data subject request | Own create | None | None | None | All |
| Archive | None | None | None | None | All |
| Permission matrix | None | None | None | None | All |
| Term and section | None | None | None | Section read | All |
| Role assignment | None | None | None | None | All |

Journal is out of scope for the first release.

## Role rules

1. Read the role from the session. Do not read it from a form.
2. Resolve `studentId` from `userId`. Do not accept it from the client.
3. Check active company membership for each employer query.
4. Check case assignment for each auditor query.
5. Check section and placement assignment for each adviser query.
6. Give admin global scope.
7. Record a reason for each admin override.
8. Check the role in the use case and in the query.
9. Check the permission in the use case and in the query.
10. Deny by default.
11. Write an audit row for each denied action.

## One role per account

A user holds one role. A person with two roles needs two accounts. The database stores one active role assignment per user. The session carries that role. The UI shows no role switcher. Do not merge two roles into one account.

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
- Publish a posting only when the company holds a valid accreditation and a valid MOA.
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

- See only assigned sections, students, and placements.
- Approve the weekly report after the employer comments.
- Submit one evaluation.
- Confirm completion after the employer confirmation.
- Do not edit company data.

### Admin

- Manage student, auditor, and adviser accounts through separate interfaces.
- Create terms and sections.
- Assign one adviser to each section. Reassign a section to another adviser.
- A section holds many students. An adviser holds many sections.
- Manage permissions.
- Approve company accounts and company memberships.
- Manage MOA records.
- Override a decision only with a reason.
- Use MFA for each admin session.
- Read the audit trail.
- Read the archive.
- The admin cannot create a new role.
- The admin cannot edit the program or course lists in the first release.
