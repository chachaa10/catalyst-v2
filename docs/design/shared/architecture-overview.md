# Architecture Overview

Scope: shared (Part A1)
Last updated: 2026-11-18
Status: Earlier design for reference

This earlier overview describes a scan service, paper authority, and module scope that do not apply to the first release. Use [Architecture](../../architecture.md) and the [LCC workflow](../../shared/lcc-ojt-workflow.md).

## 1. Purpose and boundary

The portal is one web system for one school.
Five roles use it: Admin, OJT Adviser, Student, Employer, and Company Auditor.
The portal is the working record. A paper copy holds no authority.

Inside the boundary:

- The web application.
- The database.
- The background jobs.
- The stored files.

Outside the boundary:

- The email service.
- The file store.
- The malware scan service.
- The backup service.

The portal holds no mail server.
The portal holds no file bytes in the database.
One adapter hides each outside service. A provider change touches one adapter.

## 2. Actors and external systems

| Actor or system | Type | Access |
| --- | --- | --- |
| Admin | Person | Session, global scope |
| OJT Adviser | Person | Session, assigned section courses |
| Student | Person | Session, own records |
| Employer | Person | Session, own company |
| Company Auditor | Person | Session, assigned cases |
| Email service | Service | Outbound mail only |
| File store | Service | Signed links |
| Malware scan | Service | File in, verdict out |
| Backup | Service | Read the database and the files |

The public pages are these four.

| Page | Why it is public |
| --- | --- |
| Sign-in | The person holds no session yet |
| Invitation acceptance | The invited person sets the first password |
| Employer registration | The employer holds no account yet |
| Password reset | The person cannot sign in |

All other pages need a session.
The public pages hold a rate limit. The rule sits in A11.

## 3. System context

```mermaid
flowchart LR
  subgraph People
    AD[Admin]
    AV[OJT Adviser]
    ST[Student]
    EM[Employer]
    AU[Company Auditor]
  end
  subgraph Portal
    WEB[SvelteKit web app]
    JOB[Background jobs]
    DB[(Postgres)]
    OUT[(Outbox)]
  end
  subgraph Outside
    MAIL[Email service]
    FILE[File store]
    SCAN[Malware scan]
    BACK[Backup]
  end
  AD --> WEB
  AV --> WEB
  ST --> WEB
  EM --> WEB
  AU --> WEB
  WEB --> DB
  WEB --> OUT
  JOB --> OUT
  JOB --> DB
  JOB --> MAIL
  JOB --> SCAN
  WEB --> FILE
  JOB --> FILE
  DB --> BACK
  FILE --> BACK
```

The arrows show a call, not a data copy.
The portal holds the record. The file store holds the bytes.

## 4. Modules and ownership

| Module | Owns | Main roles |
| --- | --- | --- |
| identity | Accounts, roles, permissions, invitations, sessions | All |
| academics | Terms, sections, section courses, courses, enrollment | Admin, Adviser |
| students | Student record, section course, eligibility | Student, Admin |
| organizations | Company record, membership, supervisor, MOA | Employer, Admin |
| verification | Accreditation case, evidence, decision, validity | Auditor, Admin |
| internships | Postings, slots, deadline | Employer, Student |
| applications | Applications, interviews, offers | Student, Employer |
| placements | Placement, time entries, weekly reports, evaluations, completion | Student, Employer, Adviser |
| documents | Upload, scan, signed access, retention | All |
| notifications | Templates, email, delivery record | All |
| audit | Append-only trail and denied actions | Admin, Auditor |
| reporting | Read models, reports, exports | Admin, Adviser, Auditor |
| privacy | Data subject requests, retention holds | Student, Admin |

The module list follows [docs/architecture.md](../../architecture.md).
One module owns one capability.
A module exposes one public facade.
A cross-module write calls the owning module.

The privacy module detail sits in A11.

## 5. Request path

1. The browser sends a request.
2. The web app resolves the session and the actor.
3. The role group checks the role.
4. The action checks the permission and calls one use case.
5. The use case reads and writes through ports.
6. The repository writes Postgres in one transaction.
7. The outbox row waits for the background job.
8. The job sends the email, starts the scan, and writes the result.

A read path stops at step 5.
A read writes no outbox row.
The server checks the role on each action. The screen is not a security boundary.

## 6. Data path

- Postgres holds the record.
- The file store holds the file bytes.
- The database holds the file name, the size, the type, the scan state, and the owner.
- A signed link gives short access to one file.
- A download waits for a clean scan.
- The backup copies the database and the bucket.
- A restore test runs each quarter.

## 7. Open questions and risks

- SYS-OQ-103: What is the rate limit for employer registration? Decided in A11.
- Settled: the scan choice sits in PCR-001 and SYS-DD-004. The first release holds no scan.
- Settled: the background job runs as an outbox drain in a Vercel cron (SYS-DD-002).
- Risk: The employer registration is a public door. A spam account waits for the admin approval, so the admin queue can grow.
- Risk: One school and one database make a second school a new deployment, not a setting.
