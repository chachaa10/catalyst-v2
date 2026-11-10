# Domain glossary

Use these terms in code, documents, and UI text. Read [Architecture](architecture.md) for the module map.

## Core terms

**Internship posting (OJT posting)** An employer's opening for a defined period. It has a description, slots, requirements, and an application deadline.

**Application** A student's request for one posting. The application is an aggregate root. It holds interviews and offers.

**Offer** A proposed placement from an employer to a student. The offer belongs to one application.

**Placement** An active internship relationship among a student, a company, an adviser, and an academic term.

**OJT** On-the-job training. This is the academic internship requirement for a program.

**Minimum hours** The minimum approved work time for a program. Store the value in minutes.

**Time entry** A student's logged work session. A company supervisor approves it. An adviser approves it after the supervisor.

**Journal entry** A dated reflection by a student. The student, supervisor, and adviser can read it. The supervisor and adviser can comment.

**Evaluation** A scored assessment at the end of a placement. The company supervisor and the adviser each submit one.

**Completion** The final placement state. It needs enough approved minutes and one adviser evaluation.

## People and organizations

**Company** The employer organization. The company is the tenant boundary for employer data.

**Employer** A user who acts for a company. The employer has an active membership in that company.

**Company auditor** An institution user who verifies a company. The auditor sees only assigned cases.

**Adviser** A faculty member who supervises a cohort of students. The UI also uses the term OJT adviser.

**Admin** An institution user with global scope. The admin manages accounts, programs, terms, and overrides.

**Student** A user who seeks an internship. The student belongs to a program and a cohort.

**Institution** The school that operates the portal.

**Program** A degree program with a minimum number of OJT hours.

**Cohort** A group of students under one adviser for a term.

**Term** The academic period for a placement.

## Verification

**Verification case** A review of a company for a program and a term. The case holds documents, findings, and a decision.

**Accreditation** The accepted result of a verification case. The result has a validity period.

**MOA** A memorandum of agreement between the institution and a company. A valid MOA is a condition for a posting.

## Platform terms

**Role assignment** A grant of student, employer, auditor, adviser, or admin. The grant carries a scope.

**Actor** The authenticated user with a resolved role and scope. The actor is the input to each use case.

**Tenant** A data boundary. The company is the tenant for employer data. The institution is the tenant for academic data.

**Outbox** A table of events written in the same transaction as a state change. A worker delivers the events later.

**Read model** A query shape for a screen or report. A read model is not a domain entity.

**Audit event** An append-only record of a security or business action. The audit event stores the actor, action, target, and outcome.

## Terms to keep separate

- A posting is an opening. An application is a student's request for that opening.
- A company is an organization. An employer is a user who acts for the company.
- An application can become a placement. An application is not a placement.
- An auditor verifies a company. An adviser supervises a student.
- Verification is the review process. Accreditation is the accepted result.
- A role is an authorization grant. A module is a code boundary.
