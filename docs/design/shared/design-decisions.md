# Design Decisions

Scope: shared (all parts)
Last updated: 2026-11-25
Status: Draft

## 1. How to read a decision

- Each decision holds the topic, the question, the answer, the reason, and the alternatives.
- A decision never leaves this file.
- A changed decision becomes Revised and links to the new entry.
- The status is Confirmed, Tentative, or Revised.
- The "Traces to" line names the planning ID.
- The "Affects" line names the design IDs.

## 2. Decision index

| ID | Topic | Status |
| --- | --- | --- |
| [SYS-DD-001](#sys-dd-001-system-boundary-and-public-surface) | System boundary and public surface | Confirmed |
| [SYS-DD-002](#sys-dd-002-hosting-and-managed-services) | Hosting and managed services | Confirmed |
| [SYS-DD-003](#sys-dd-003-email-transport) | Email transport | Confirmed |
| [SYS-DD-004](#sys-dd-004-file-check-without-a-scan) | File check without a scan | Confirmed |
| [SYS-DD-005](#sys-dd-005-record-list-and-snapshot-rule) | Record list and snapshot rule | Confirmed |
| [SYS-DD-006](#sys-dd-006-keys-and-identifiers) | Keys and identifiers | Confirmed |
| [SYS-DD-007](#sys-dd-007-status-sets-and-archive-state) | Status sets and archive state | Confirmed |
| [SYS-DD-008](#sys-dd-008-permission-matrix-shape) | Permission matrix shape | Confirmed |
| [SYS-DD-009](#sys-dd-009-authentication-and-sessions) | Authentication and sessions | Confirmed |
| [SYS-DD-010](#sys-dd-010-notice-list-and-timing) | Notice list and timing | Confirmed |
| [SYS-DD-011](#sys-dd-011-file-handling) | File handling | Confirmed |
| [SYS-DD-012](#sys-dd-012-audit-event-list) | Audit event list | Confirmed |
| [SYS-DD-013](#sys-dd-013-reporting-and-exports) | Reporting and exports | Confirmed |
| [SYS-DD-014](#sys-dd-014-navigation-and-layout) | Navigation and layout | Confirmed |
| [SYS-DD-015](#sys-dd-015-security-and-privacy) | Security and privacy | Confirmed |
| [SYS-DD-016](#sys-dd-016-non-functional-design) | Non-functional design | Confirmed |
| [SYS-DD-017](#sys-dd-017-part-a-freeze) | Part A freeze | Confirmed |
| [ADM-DD-001](#adm-dd-001-the-import-file-type) | The import file type | Confirmed |
| [ADM-DD-002](#adm-dd-002-the-term-reopen) | The term reopen | Confirmed |
| [ADM-DD-003](#adm-dd-003-the-holiday-screen) | The holiday screen | Confirmed |
| [ADV-DD-001](#adv-dd-001-the-announcement-audience) | The announcement audience | Confirmed |
| [ADV-DD-002](#adv-dd-002-the-evaluation-comment) | The evaluation comment | Confirmed |
| [ADV-DD-003](#adv-dd-003-the-workload-export) | The workload export | Confirmed |
| [STU-DD-001](#stu-dd-001-the-own-transcript-export) | The own transcript export | Confirmed |
| [STU-DD-002](#stu-dd-002-the-consent-text) | The consent text | Confirmed |
| [EMP-DD-001](#emp-dd-001-the-posting-close-with-open-work) | The posting close with open work | Confirmed |
| [EMP-DD-002](#emp-dd-002-the-applicant-fields) | The applicant fields | Confirmed |
| [EMP-DD-003](#emp-dd-003-the-supervisor-edit) | The supervisor edit | Confirmed |
| [AUD-DD-001](#aud-dd-001-the-decision-reason) | The decision reason | Confirmed |
| [AUD-DD-002](#aud-dd-002-the-compliance-report-export) | The compliance report export | Confirmed |
| [SYS-DD-018](#sys-dd-018-the-design-readiness-check) | The design readiness check | Confirmed |
| [SYS-DD-019](#sys-dd-019-discovery-not-allocation) | Discovery, not allocation | Confirmed |
| [SYS-DD-020](#sys-dd-020-the-fixed-match-score) | The fixed match score | Confirmed |
| [SYS-DD-021](#sys-dd-021-the-archive-row-and-the-audit-row) | The archive row and the audit row | Confirmed |
| [SYS-DD-022](#sys-dd-022-placement-clearance-and-company-evidence) | Placement clearance and company evidence | Confirmed |
| [SYS-DD-023](#sys-dd-023-company-registration-and-representative-access) | Company registration and representative access | Confirmed |
| [SYS-DD-024](#sys-dd-024-recruitment-and-clearance-gates) | Recruitment and clearance gates | Revised |
| [SYS-DD-025](#sys-dd-025-lcc-ojt-baseline) | LCC OJT baseline | Confirmed |
| [SYS-DD-026](#sys-dd-026-admin-scope-and-program-hours) | Admin scope and program hours | Confirmed |

## 3. Decisions

### SYS-DD-001 System boundary and public surface

Topic: The edge of the system and the pages that open without a sign-in.

Question asked: Where is the edge of the system, and which pages open without a sign-in?

Decision: One web system for one school. The public pages are sign-in, invitation acceptance, employer registration, and password reset. Email, file storage, malware scan, and backup sit outside behind one adapter each. One database. No tenant switch. The school record holds the name, the time zone, and the calendar.

Reason: The plan settles one school and five roles. The outside services hold no record of their own. One database keeps the record consistent.

Alternatives considered:

- A public company directory. Rejected. No story asks for it.
- File bytes in the database. Rejected. The backup and the scan cost more.
- Multi-tenant use from day one. Rejected. The scope excludes it.

Traces to: overview-and-scope §2, §3, and §7. BR-001, BR-002, BR-019, and BR-031.

Affects: A2 to A12, all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-002 Hosting and managed services

Topic: The web host, the database, the file store, and the background work.

Question asked: Which services run the portal?

Decision: Vercel Pro for the web app. Neon Postgres for the database. Neon Object Storage for the files. An outbox table plus a Vercel cron each minute for the background work. The application stack stays SvelteKit, Prisma, Better Auth, oRPC, and Effect. The email service and the scan service stay open.

Reason: The repository already holds these configs. One provider for the database and the files reduces the accounts. The outbox avoids a queue service.

Alternatives considered:

- Cloudflare R2. Rejected. A second provider for one bucket.
- A single VPS with Docker. Rejected. The school has no server operator.
- A queue service. Rejected. The volume is low.

Traces to: BR-005, BR-029, BR-030, BR-076, and BR-102. docs/architecture.md.

Affects: A6, A7, A8, A9, and A12.

Date: 2026-11-18

Status: Confirmed.

Update: The oRPC part of this decision is superseded by #49. The app keeps
SvelteKit `load`, form actions, and SvelteKit endpoints for HTTP APIs. The
hosting and managed-service choices in this decision stay in force.

### SYS-DD-003 Email transport

Topic: The service that sends the notices.

Question asked: Which service sends the email?

Decision: Gmail SMTP with an app password. The sender is `catalyst.jobportal@gmail.com`. The portal queues each notice. A large batch sends over more than one day when the daily cap is near. A school domain can replace the Gmail address later.

Reason: The school already holds the account and the SMTP credential in the environment.

Alternatives considered:

- Resend. Rejected. The school holds no domain and no paid account.

Traces to: BR-027, BR-044, BR-091, BR-102, BR-106, and BR-107.

Affects: A6 and A11.

Date: 2026-11-18

Status: Confirmed.

Risk: A free Gmail account sends about 500 recipients a day. A large invitation batch can reach the cap. Some notices can go to the spam folder.

### SYS-DD-004 File check without a scan

Topic: The check before a download.

Question asked: Do we scan a file before a download?

Decision: No malware scan in the first release. The system checks the file type and the size. It forces a download and never shows a file inline. PCR-001 records the plan change.

Reason: The school skips the scan service. The type check and the size cap still block a wrong file and a large file.

Alternatives considered:

- A private ClamAV container. The school rejected it.
- A public scan API. Rejected. The files hold personal data.

Traces to: BR-076, BR-094, and PCR-001.

Affects: A7 and all file screens.

Date: 2026-11-18

Status: Confirmed.

Risk: The type check does not detect malware. A bad file can reach the school and other employers.

### SYS-DD-005 Record list and snapshot rule

Topic: The stored records and the facts that a record copies.

Question asked: Which records do we store, and which facts does a record copy?

Decision: 35 records in six groups: identity, school, student, company, work, and platform. A placement copies the course hours, the adviser of record, the student name, and the company name at the start. It also copies the program and the section course code. A later change does not rewrite the placement.

The completion form copies the approved hours, the two evaluation summaries, the names, and the two dates at the adviser confirmation.

The design adds the placement start date, end date, and supervisor name. The plan holds no placement field list.

Reason: The record must answer a question years later. A current name or a current adviser can change.

Alternatives considered:

- Read the current values at display time. Rejected. The old form would change.
- Store only the links. Rejected. A renamed record would break the evidence.

Traces to: BR-010, BR-015, BR-041, BR-101, BR-104, and BR-105.

Affects: A3, A9, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-006 Keys and identifiers

Topic: Internal keys, business keys, and the student ID conflict.

Question asked: How do we key the records, and how do we resolve the student ID conflict?

Decision: Every record holds an internal time-ordered ID. The screen never shows it. A business key stays unique and indexed. The student ID is unique among active student records. A program change marks the old record "superseded" and creates a new record with the same student ID. The database enforces the partial unique keys with a partial unique index.

Reason: BR-093 and BR-063 both hold only if the uniqueness applies to active records. The internal ID keeps a stable key across a rename or a correction.

Alternatives considered:

- A global unique student ID with an in-place update. Rejected. BR-063 says a new record.
- A suffix on the student ID. Rejected. The student signs in with 8 digits.

Traces to: BR-003, BR-006, BR-016, BR-021, BR-052, BR-053, BR-063, BR-093, and BR-101.

Affects: A3, A4, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-007 Status sets and archive state

Topic: The status values and the archive.

Question asked: Which status values do the records hold, and how does the archive work?

Decision: Each record holds one status from a fixed set. The case set adds "closed_unapproved" for BR-090. The archive is a state on the row with an archive time and a reason. The row stays in the same table. The archive screen reads only. No restore.

Reason: The plan names most states. BR-090 needs a state for a case that passes the term end. The plan says no delete and no restore.

Alternatives considered:

- A separate archive table. Rejected. It doubles the schema and the queries.
- A hard delete. Rejected. The plan forbids it.

Traces to: BR-014, BR-030, BR-090, and BR-104.

Affects: A3, A8, and A9.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-008 Permission matrix shape

Topic: The matrix, the record scope, and the lockout guard.

Question asked: How does the matrix grant an action, and how do we prevent a lockout?

Decision: The matrix is data. The resource and action names are fixed in code. The admin sets each cell. A change applies on the next request. The action and the record scope are separate. The scope limits the rows.

The absolute blocks are scope rules: the auditor reads no student data, the adviser reads no company document, and a student reads no other student. The system blocks a save that leaves no active admin with the account and permission actions.

Reason: The plan gives the admin the matrix. A wrong cell must not lock the school out. The scope rules keep the sensitive rows closed.

Alternatives considered:

- A code-only matrix. Rejected. BR-006 says the admin edits it.
- A per-user permission. Rejected. The plan uses roles.

Traces to: BR-003, BR-005, BR-006, BR-029, BR-039, BR-085, and BR-097.

Affects: A4, A5, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-009 Authentication and sessions

Topic: Sign-in, session life, passwords, and recovery.

Question asked: How does each person sign in, how long does a session last, and how does a person recover?

Decision: Staff and employer sign in with email. The student signs in with the 8-digit student ID. Better Auth holds the credential. A session ends after 8 hours without activity and 7 days after sign-in. A deactivation ends all sessions.

A password holds 12 characters minimum. No rule about upper case or symbols applies. A list of common passwords stays blocked. The employer can sign in before approval and sees a waiting page. Staff use a reset link. The student asks the admin for a new invitation.

The admin uses the setup command.

Reason: The plan fixes the invitation paths and the student ID sign-in. The session life balances a shared computer and a phone.

Alternatives considered:

- A 30-day session. Rejected. A shared computer would stay open.
- A 1-hour session. Rejected. The adviser queue would sign out too often.

Traces to: BR-003, BR-004, BR-007, BR-018, BR-065, BR-066, BR-080, and BR-093.

Affects: A5, A11, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-010 Notice list and timing

Topic: The notice events, the templates, the timing, and the delivery record.

Question asked: Which events send a notice, when, and what does the record hold?

Decision: 27 notice events: 22 plan notices, 3 identity notices, 1 announcement email, and 1 employer expiry warning (PCR-002). A state change sends at once. An expiry warning sends at 07:00 school time, 30 days before. The offer reminder sends at 09:00 one school day before. A failed send retries after 1, 5, and 15 minutes. Then it shows as failed.

The delivery record holds one row for each notice: recipient, template, status, sent time. No read time. The template text lives in code. The row holds the template key and the related record. The admin sees failed notices and can resend.

Reason: The plan fixes the notice events and the email channel. The queue protects the Gmail daily cap. The row holds no body, so a password never enters the record.

Alternatives considered:

- A daily digest. Rejected. A time-critical notice would wait.
- A template table. Rejected. The text changes with a release.

Traces to: BR-018, BR-027, BR-044, BR-048, BR-091, BR-102, BR-106, BR-107, and PCR-002.

Affects: A6, A8, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-011 File handling

Topic: Upload, type check, storage, access, and retention.

Question asked: How does a file reach the store, and when can a person download it?

Decision: The browser uploads direct to the store with a signed link. The server records the file and checks the real type in a background job. The states are uploaded, checking, ready, and rejected. A download waits for ready. Company documents and the MOA are PDF, JPG, or PNG. The weekly report, the resume, and the cover letter are PDF.

Each file is at most 10 MB. A signed download link lasts 5 minutes. The server checks the record scope first. The file stays with the record and moves to the archive with it.

Reason: Vercel limits a function body to 4.5 MB, and a file can reach 10 MB. The direct upload avoids the limit. The type check blocks a wrong file. The short link limits a shared link.

Alternatives considered:

- A server upload. Rejected. The 4.5 MB limit.
- A public bucket. Rejected. The files hold personal data.

Traces to: BR-069, BR-076, BR-077, BR-094, BR-096, and PCR-001.

Affects: A7, A11, and all file screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-012 Audit event list

Topic: The audit events and the read rule.

Question asked: Which actions write an audit row, and does a read write one?

Decision: The audit holds one row for each state change, each override, each denied action, and each sensitive read. An ordinary read writes no row. The sensitive reads are the student record, the resume, the cover letter, the company document, the MOA, the evaluation, and the report export. The row holds the actor, the role, the action, the target, the reason, the outcome, the time, and the request id. The trail is append-only.

The admin reads it. A read of the audit writes no row. The trail stays for the term plus one academic year, then moves to the archive. The row holds no name and no email.

Reason: BR-029 covers the state changes and the overrides. BR-097 covers a sensitive read. An ordinary read would fill the table.

Alternatives considered:

- Every read writes a row. Rejected. The volume is too high.
- No read audit. Rejected. BR-097 needs the sensitive read.

Traces to: BR-023, BR-029, BR-030, and BR-097.

Affects: A8, A11, and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-013 Reporting and exports

Topic: The report source, filters, export, and access.

Question asked: Where does each report read, and who can export it?

Decision: Five reports read from Postgres read models. The filters are term, program, company, adviser, section course, status, and a date range. Each report exports to CSV with the current filter. The cap is 50,000 rows. Above the cap, a background job sends a link.

The admin reads all five. The adviser reads the workload report. The employer reads the company engagement report for the own company. The auditor reads the compliance report for the assigned cases. The student reads the own progress row.

Reason: The plan fixes five reports. One database keeps the data in step. The read model keeps a report fast.

Alternatives considered:

- A report table. Rejected. A stale copy.
- A separate analytics store. Rejected. One database.

Traces to: BR-005, BR-028, BR-045, and BR-103.

Affects: A9 and all report screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-014 Navigation and layout

Topic: The shell, the page anatomy, the states, and the phone layout.

Question asked: How does a person move through the portal, and what does a page hold?

Decision: One shell for each role. The shell holds a top bar, a side menu, and a content area. The role home holds the next actions and the counts. A page holds a title, a status badge, the primary action, a filter bar, a table or a form, and a detail panel.

The four states are empty, loading, error, and success. A phone shows a table as a card list. The access target is WCAG 2.1 AA.

Reason: The plan holds no screen list. One shell keeps the roles consistent. The card list keeps a phone usable.

Alternatives considered:

- A separate layout for each role. Rejected. More work.
- A desktop-only table. Rejected. The student uses a phone.

Traces to: overview-and-scope §8, BR-047, and the success measure for a phone.

Affects: A10 and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-015 Security and privacy

Topic: The data classes, the request path, the consent record, and the limits.

Question asked: How do we protect the data, and how does a person exercise a privacy right?

Decision: Four data classes: public, internal, sensitive, and restricted. A sensitive read writes an audit row. A data subject request is decided within 10 school days. The academic record stays. The contact data can be corrected or removed.

The student accepts one consent line at apply. The application row holds the consent time. The log line holds the IDs and the outcome. The rate limits are 100 each minute for each user, 10 for auth, and 30 for the public pages.

Reason: The plan sets the privacy duty. The consent time records the share. The rate limits reduce a flood.

Alternatives considered:

- A consent table. Rejected. One field is enough.
- A deletion of the academic record. Rejected. The retention rule keeps it.

Traces to: BR-030, BR-062, BR-104, and overview-and-scope §8.

Affects: A11 and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-016 Non-functional design

Topic: The speed, uptime, backup, load, access, and log targets.

Question asked: Which numbers make the design testable?

Decision: A page loads under 2 seconds on the school network. The server answers under 300 ms. A report runs under 1 second. The audit query runs under 2 seconds. The uptime target is 99.5% each month.

A daily backup restores to any minute in the last 7 days. A restore test runs each quarter. The pilot holds 500 students and 100 companies. The access target is WCAG 2.1 AA. One log line covers each request.

Reason: The plan sets the 2-second page and the daily backup. The other numbers make the target testable.

Alternatives considered:

- A 99.9% target. Rejected. The provider and the small team cannot promise it.
- A weekly backup. Rejected. The plan says daily.

Traces to: overview-and-scope §5 and §8, BR-030, and BR-104.

Affects: A12 and all role screens.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-017 Part A freeze

Topic: The Part A freeze, the region, and the school record.

Question asked: Is Part A frozen, with the Singapore region and the setup-command school record?

Decision: Part A is frozen on 2026-11-18. The database and the bucket sit in Singapore. The setup command sets the school name and the time zone. The admin reads them. No edit screen in the first release. A later Part A change needs a new design decision.

Reason: The school confirmed the region and the school record. The freeze keeps the foundation stable for the role designs.

Alternatives considered:

- An admin edit screen for the school record. Rejected. One school and one setup.

Traces to: SYS-DD-001 to SYS-DD-016.

Affects: Part B1 to Part C.

Date: 2026-11-18

Status: Confirmed.

### ADM-DD-001 The import file type

Topic: The student import file type.

Question asked: Does the import take CSV, XLSX, or both?

Decision: CSV only in the first release. A template holds the nine fields. XLSX waits.

Reason: One parser and one template. The CSV is easy to correct in a spreadsheet.

Alternatives considered:

- CSV and XLSX. Rejected. Two parsers and two error paths.

Traces to: ADM-US-008 and BR-026.

Affects: ADM-SC-011 and ADM-FM-006.

Date: 2026-11-18

Status: Confirmed.

### ADM-DD-002 The term reopen

Topic: The term reopen.

Question asked: Can the admin reopen a closed term?

Decision: No. A closed term keeps the live work open and takes no new record. The admin starts a new term.

Reason: The plan states no return path from closed. A reopen would change the record for a finished period.

Alternatives considered:

- A reopen with a reason. Rejected. The record would change after the close.

Traces to: ADM-US-004 and BR-014.

Affects: ADM-SC-003 and ADM-WD-001.

Date: 2026-11-18

Status: Confirmed.

### ADM-DD-003 The holiday screen

Topic: The holiday screen.

Question asked: Who enters the school holidays that the clock reads?

Decision: The admin enters a date and a name for one term on a holiday screen. The clock reads the list.

Reason: BR-031 pauses the clock on a holiday. The plan holds no screen for the list.

Alternatives considered:

- A holiday list in code. Rejected. The school changes the list each year.

Traces to: BR-031 and ADM-D-024.

Affects: ADM-SC-008 and ADM-FM-004.

Date: 2026-11-18

Status: Confirmed.

### ADV-DD-001 The announcement audience

Topic: The announcement audience after a placement move.

Question asked: Does the announcement reach the section course students or the adviser of record students?

Decision: The announcement reaches the students in the section courses assigned to the adviser at the post time. A moved placement does not bring the old adviser's announcement. The student board shows the announcements from the current section course adviser.

Reason: BR-047 names the assigned section courses. STU-US-010 is a summary. The rule wins.

Alternatives considered:

- The adviser of record students. Rejected. The audience would change after a move.

Traces to: BR-047, STU-US-010, and ADV-US-013.

Affects: ADV-SC-009 and the student announcement screen.

Date: 2026-11-18

Status: Confirmed.

### ADV-DD-002 The evaluation comment

Topic: The evaluation comment.

Question asked: Is the evaluation comment needed?

Decision: The five scores are needed. The comment is optional.

Reason: BR-040 names the five scores. It does not name the comment.

Alternatives considered:

- A needed comment. Rejected. It adds a block with no rule.

Traces to: BR-040.

Affects: ADV-FM-002 and the employer evaluation form.

Date: 2026-11-18

Status: Confirmed.

### ADV-DD-003 The workload export

Topic: The workload report export.

Question asked: Does the adviser export the workload report?

Decision: The adviser exports the workload report as CSV with the current filter.

Reason: The plan leaves the export open. The report is the own queue. The CSV helps a bulk review.

Alternatives considered:

- No export. Rejected. The adviser can print the table.

Traces to: BR-045.

Affects: ADV-SC-010.

Date: 2026-11-18

Status: Confirmed.

### STU-DD-001 The own transcript export

Topic: The student transcript export.

Question asked: Does the student export the own record?

Decision: No student export in the first release. The progress page shows the own approved hours, the course total, and the remaining hours. The student asks the admin for a record.

Reason: The plan leaves the export open. The report list is admin-side. One less export path.

Alternatives considered:

- A CSV export of the own row. Rejected. The phone flow is read-only.

Traces to: STU-US-009 and BR-005.

Affects: STU-SC-012.

Date: 2026-11-18

Status: Confirmed.

### STU-DD-002 The consent text

Topic: The consent at apply.

Question asked: How does the student consent to the share with the employer?

Decision: One consent line at apply. The text says the school shares the resume, the cover letter, the name, the program, and the year level with this employer. The application row holds the consent time.

Reason: The architecture note asks for consent before the share. One line and one time field keep it simple.

Alternatives considered:

- A consent page. Rejected. One line is enough.

Traces to: STU-US-004, BR-077, and SYS-DD-015.

Affects: STU-FM-001.

Date: 2026-11-18

Status: Confirmed.

### EMP-DD-001 The posting close with open work

Topic: The fate of the open work when a posting closes.

Question asked: Does a close cancel the open applications, interviews, and offers?

Decision: A close stops new applications. The open applications, interviews, and offers continue. The employer decides each. The posting shows closed.

Reason: The plan does not state the fate of the open work. A forced cancel would strand a student and an offer.

Alternatives considered:

- Cancel every open record. Rejected. A student would lose an offer for no fault.

Traces to: BR-071 and EMP-US-009.

Affects: EMP-SC-008 and EMP-EH-008.

Date: 2026-11-18

Status: Confirmed.

### EMP-DD-002 The applicant fields

Topic: The student fields that the employer reads.

Question asked: Which student fields does the employer read?

Decision: The employer reads the applicant name, the program, and the year level. The email and the student ID stay hidden.

Reason: The employer reviews the fit. The contact goes through the portal notices.

Alternatives considered:

- The full student record. Rejected. The employer needs no school data.

Traces to: BR-077 and SYS-DD-008.

Affects: EMP-SC-010.

Date: 2026-11-18

Status: Confirmed.

### EMP-DD-003 The supervisor edit

Topic: The supervisor name on a live placement.

Question asked: Can the employer change the supervisor name?

Decision: The employer names the supervisor as free text. The employer can change the name while the placement is live. The change writes an audit row.

Reason: BR-079 keeps the supervisor without an account. EMP-EC-006 needs a change path.

Alternatives considered:

- A supervisor account. Rejected. BR-079 excludes it.

Traces to: BR-079 and EMP-EC-006.

Affects: EMP-SC-014.

Date: 2026-11-18

Status: Confirmed.

### AUD-DD-001 The decision reason

Topic: The reason on an approve and a reject.

Question asked: Does an approval need a reason?

Decision: An approve and a reject both need a reason of 10 to 500 characters. A rejection names one failed item: licence, registration, MOA, program, or term.

Reason: BR-087 says the decision holds a reason and a rejection names the failed item. One rule for both decisions.

Alternatives considered:

- A reason only on reject. Rejected. The plan says the decision holds a reason.

Traces to: BR-087 and AUD-US-003.

Affects: AUD-FM-001.

Date: 2026-11-18

Status: Confirmed.

### AUD-DD-002 The compliance report export

Topic: The compliance report export.

Question asked: Does the auditor export the compliance report?

Decision: The auditor exports the compliance report as CSV with the current filter.

Reason: The plan leaves the export open. The report is the own case list.

Alternatives considered:

- No export. Rejected. The admin exports the same report.

Traces to: BR-005 and AUD-US-008.

Affects: AUD-SC-005.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-018 The design readiness check

Topic: The Part C readiness check.

Question asked: Is the design ready to build?

Decision: The design is complete. All 78 stories trace to a design item. The design holds 72 screens, 44 forms, 14 workflows, and 31 decisions. Two plan change requests are confirmed and none is open. The permissions matrix has no conflict.

Every screen holds four states. Every workflow holds a status flow, a failure path, and the notices.

Reason: Part C found no missing hand-off, no permission gap, and no untraced story.

Alternatives considered:

- Hold the design for more detail. Rejected. The remaining items are build details.

Traces to: all 78 stories.

Affects: Part C.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-019 Discovery, not allocation

Topic: The job of the match.

Question asked: Does the match rank the postings for the student, or assign students to slots?

Decision: The first release ranks the eligible postings for one student. It does not assign a placement. The employer applicant ranking waits for phase 2.

Reason: The panelist asks for easy discovery. Allocation needs capacity rules, a preference order, and a fairness policy. The scope stays small.

Alternatives considered:

- An allocation system. Rejected for the first release. The school may need it later.
- An employer applicant ranking. Rejected for phase 1. The data arrives after the student applies.

Traces to: the panelist request. The matching interview Q1.

Affects: the student screens, the admin matching settings, and the matching design.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-020 The fixed match score

Topic: The method that ranks the postings.

Question asked: Does the match use a learned model, an embedding model, or a fixed score?

Decision: A fixed weighted score over five factors. The weights are skills 50, location 15, work mode 10, date fit 15, and freshness 10. The score computes on read. The student sees a label and the reasons. The raw score stays in the admin audit.

Reason: The school needs an audit trail. The volume is small. A learned model needs labeled data that the portal does not hold.

Alternatives considered:

- An embedding model with pgvector. Rejected for the first release. It adds a model, a vector index, and a weak explanation.
- A learned ranker. Rejected. It needs click data and training work.
- A materialized score table. Rejected. The score changes when the profile or the posting changes.

Traces to: the matching interview Q4, Q10, and Q12.

Affects: the matching design, the data model, and the admin settings.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-021 The archive row and the audit row

Topic: The archive storage for a business record and an audit row.

Question asked: Does the archive copy a row into a second table, or hold a state on the row?

Decision: A business record holds an archive state on its own row. The row stays in the same table. No restore exists. The audit row holds an archive time. The unused archive copy table goes.

Reason: One rule for the archive. A second table doubles the schema and the queries. The audit row needs the same state as the business record.

Alternatives considered:

- A separate archive table for each record. Rejected. It doubles the schema and the queries.
- A hard delete. Rejected. The plan forbids it.

Traces to: BR-030, BR-104, SYS-DD-007.

Affects: A8, A9.

Date: 2026-11-18

Status: Confirmed.

### SYS-DD-022 Placement clearance and company evidence

Decision: An accepted offer or a signed company acceptance form does not start a placement. Both routes use one school clearance checklist before work can start.

A company can host a student without an Employer account. The adviser records signed company decisions in that case. The record distinguishes the company signer from the adviser who enters it.

Reason: Students can find companies outside the portal. The school applies the same start checks and keeps the same decision owners on both routes.

Traces to: [STU-D-016](../../03-student/decision-log.md#stu-d-016-student-journey-and-placement-clearance).

Affects: Offer acceptance, placement state, the adviser’s clearance work, and company evidence intake. The data model and permission changes wait for the role reviews.

Date: 2026-11-25.

Status: Confirmed.

### SYS-DD-023 Company registration and representative access

Decision: Check proof of registration at company creation. Keep that evidence decision separate from membership approval and program and term accreditation.

A company’s work belongs to the company, not an individual representative. An active representative can act on company work. Losing representative access does not end a placement at a company that can still host.

Reason: Registration can precede a MOA. A staff change must not remove a student’s placement or let a departed person see the company’s data.

Traces to: [EMP-D-015 and EMP-D-016](../../04-employer/decision-log.md#4-employer-workflow-review).

Affects: Company creation, auditor case review, employer access, hiring, and active placements.

Date: 2026-11-25. Status: Confirmed.

### SYS-DD-024 Recruitment and clearance gates

Decision: Registration verification and representative access control recruitment. An authorized company can recruit conditionally where school policy allows it. A valid MOA, program and term accreditation, and student clearance still control when work can start.

The student can respond to a conditional offer without withdrawing other applications. The student confirms after the company meets the conditions.

Traces to: [AUD-D-011](../../05-auditor/decision-log.md#aud-d-011-conditional-recruitment).

Affects: Posting eligibility, offer response, the Student progress view, and placement clearance. The implementation design must distinguish the conditional response from confirmation.

Date: 2026-11-25. Status: Confirmed.

### SYS-DD-025 LCC OJT baseline

Decision: Match the [LCC workflow](../../shared/lcc-ojt-workflow.md). The Company Auditor decides company and representative access for recruitment. The adviser alone clears the student’s initial folder. This release does not use program and term accreditation or conditional offers based on MOA status.

Use the adviser’s templates, a private journal, signed WARs for hours, one signed PEF, and an adviser decision on the uploaded Narrative Report. Do not add daily time approval, a second evaluation, or a weekly upload or review timer.

Reason: The actual school process needs fewer steps than the earlier design. The portal should reduce repeated writing and make the next action clear.

Revises: SYS-DD-022, SYS-DD-023, and SYS-DD-024 where they describe different decision owners, accreditation, or signed company evidence. Use the [first-release guide](../../README.md#2-first-release-guidance) to find current role workflows. Earlier designs do not set feature scope.

Date: 2026-11-25. Status: Confirmed.

### SYS-DD-026 Admin scope and program hours

Decision: Separate roster and account support from student OJT review. Admin progress reports and exports show totals, not individual records. An Admin request shows its arrival date and has no review timer.

Any adviser assigned to a program can set its school-approved OJT hours target. Changes apply to students who did not complete OJT. Evaluate PEF download and final acceptance against the current target without changing saved signed files.

Sources: [ADM-D-038](../../01-admin/decision-log.md#adm-d-038-school-setup-and-access) and [ADM-D-039](../../01-admin/decision-log.md#adm-d-039-program-hours-target).

Date: 2026-11-25. Status: Confirmed.

### SYS-DD-027 The initial folder draft

Decision: The placements module owns the initial folder draft. The draft holds one route, the outside host fields, and one ready student document for each folder item. It sits on the student profile, so only the own student reads it.

A draft is not a submission. It holds no revision, no decision, and no audit row. The module refuses a draft file that belongs to another record. The screen fills the editor from the server draft only while no clearance is in review and no clearance is cleared. A returned folder opens the editor again.

The file lives in the documents store with the `student_profile` owner. No signed PDF enters shared browser storage. A successful send removes the draft, so a later visit cannot send the folder again.

Affects: The placements module, the documents store, and the Student initial
folder screen.

Date: 2026-11-26. Status: Confirmed.

### SYS-DD-028 Action feedback and reminders

Decision: An action result shows as a toast. A reminder stays inline in an alert near the record it names. The two never swap places.

The toast sits at the bottom right at 360 pixels wide. It pairs the tone with an icon and a status word, so color never carries the meaning alone. A success dismisses after 5 seconds. An error stays until the person closes it, because it names the recovery. Field errors stay under their field, and a form failure shows the server sentence in the toast.

One component, `apps/web/src/lib/feedback/action-feedback.svelte`, reads the action result on the client. It shows the result once per submission, so a repeated save answers again and a resize stays quiet. A redirect result carried in `?notice=` shows once and leaves the address bar. The toaster is mounted once in the root layout.

Affects: every role screen, `DESIGN.md`, and `docs/ui-system.md`.

Date: 2026-11-29. Status: Confirmed.

## 4. Revised decisions

None.
