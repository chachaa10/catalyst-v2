# Domain glossary

Use these terms in code, documents, and UI text. Read [Architecture](architecture.md) for the module map. Read [Planning](planning.md) and [Requirements](requirements.md) for the product scope.

## Core terms

**Internship posting (OJT posting)** An employer's opening for a defined period. It holds a description, slots, conditions, and an application deadline.

**Application** A student's request for one posting. The application is an aggregate root. It holds interviews and offers.

**Offer** A proposed placement from an employer to a student. The offer belongs to one application. It holds a response deadline.

**Placement** An active internship relationship among a student, a company, a section, an adviser, a supervisor, and an academic term.

**OJT** On-the-job training. This is the academic internship requirement for a program.

**Minimum hours** The minimum approved work time for a practicum course. Store the value in minutes. A program supplies the default.

**Time entry** A student's logged work session. The employer approves each entry. The adviser approves the weekly total.

**Weekly report** A student's weekly accomplishment report. The report is one PDF. The adviser approves it after the employer comments.

**Journal entry** A dated reflection by a student. The student, supervisor, and adviser can read it. The supervisor and adviser can comment. This is out of scope for the first release.

**Evaluation** A scored assessment at the end of a placement. The employer and the adviser each submit one. The evaluation uses five criteria on a 1 to 5 scale.

**Completion** The final placement state. It needs enough approved minutes, two evaluations, an employer confirmation, and an adviser confirmation.

**Completion form** The exported record of a completed placement. It shows the student, company, course, approved hours, evaluation scores, and the two confirmation dates. The employer and the adviser sign it.

## People and organizations

**Company** The employer organization. The company is the tenant boundary for employer data.

**Company membership** A link between an employer user and a company. The admin approves the membership.

**Employer** A user who acts for a company. The employer holds an active membership in that company.

**Company auditor** An institution user who verifies a company. The auditor sees only assigned cases.

**Adviser** A faculty member who supervises one or more sections. The UI also uses the term OJT adviser.

**Admin** An institution user with global scope. The admin manages student, auditor, and adviser accounts, terms, sections, permissions, overrides, reports, and the audit trail.

**Student** A user who seeks an internship. The student belongs to a program and a section.

**Institution** The school that operates the portal.

**Program** A degree program. The program supplies the default OJT hours for its practicum courses. The first release holds 14 programs in code.

**Practicum course** A course that carries the OJT hours for a program and a term. The first release holds `OJT1` and `OJT2` in code.

**Section** A class group for one program, one practicum course, and one term. A section holds many enrolled students. One adviser manages a section. An adviser can manage many sections. The admin assigns the adviser.

**Cohort** A legacy term for a section. Use section in new text.

**Course enrollment** A link between a student, a practicum course, a term, and a section. The enrollment carries the active status.

**Term** The academic period for a placement. A term uses planned, active, and closed states.

## Verification

**Verification case** A review of a company for a program and a term. The case holds documents, findings, and a decision. The employer opens the case.

**Accreditation** The accepted result of a verification case. The result holds a validity period of one academic term.

**MOA** A memorandum of agreement between the institution and a company. A valid MOA is a condition for a posting. It lasts one academic year.

## Platform terms

**Role** One of five fixed roles: student, employer, auditor, adviser, or admin.

**Role assignment** A grant of one role to one user. The first release allows one active role per account. The grant carries a scope.

**Permission** An allowed action on a resource, such as `application.read` or `posting.write`.

**Role permission** A link between a role and a permission. The admin edits the link. The audit log records each change.

**Permission matrix** The full set of role permission links. The admin edits it per role, resource, and action.

**Actor** The authenticated user with a resolved role and scope. The actor is the input to each use case.

**Tenant** A data boundary. The company is the tenant for employer data. The institution is the tenant for academic data.

**Outbox** A table of events written in the same transaction as a state change. A worker delivers the events later.

**Read model** A query shape for a screen or report. A read model is not a domain entity.

**Document** A stored file with an owner, a type, a MIME type, a size, a scan status, and a storage key.

**Notification** A message for one user. The first release uses email only.

**Data subject request** A student request to correct or delete personal data. The admin reviews it and records a decision.

**Archive** A read-only store for records after the retention period. The admin can read it.

**Audit event** An append-only record of a security or business action. The audit event stores the actor, action, target, outcome, reason, and time.

## Terms to keep separate

- A posting is an opening. An application is a student's request for that opening.
- A company is an organization. An employer is a user who acts for the company.
- An application can become a placement. An application is not a placement.
- An auditor verifies a company. An adviser supervises a student.
- Verification is the review process. Accreditation is the accepted result.
- A role is an authorization grant. A module is a code boundary.
