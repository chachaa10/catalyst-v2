# LCC OJT release checklist

Scope: The confirmed first release in [the docs index](docs/README.md). The older designs and archive do not override the baseline.

## Run record

- Base: `c356299e9c05cd041a08e3a744257bd212d71d2f`
- Integration branch: `feat/lcc-five-role-release`
- Orchestration, decisions, and UI/UX: `openai/gpt-6.2-sol`. While Sol is away, the UI/UX calls go to the Pi Durable lane (`opencode-go/deepseek-v4.1-flash`).
- Implementation lanes: three Pi Durable worktrees. The Pi Durable default routes to `opencode-go/deepseek-v4.1-flash` (DeepSeek V4.1 Flash 1017).
- Mark a box only after the code and its check pass. Record missing evidence here.
- Isolated work: frontend routes and forms, backend use cases and scope checks, and database constraints and synthetic fixtures.
- Integration: GPT-6.2 Sol owns the shared Terms flow and the object storage access boundary.

## Role acceptance

- [ ] **Admin:** Set up the term, roster, staff access, and adviser assignments. Recover access and reassign records with history. Show aggregate OJT reports without access to student OJT files or decisions.
- [ ] **OJT Adviser:** Share orientation and templates. Review assigned initial folders, record signed WAR hours, set the program target, and decide Narrative Reports. Record returns and corrections with history.
- [ ] **Student:** Use templates and apply to postings or bring an outside company. Submit the initial folder, keep a private journal, draft or upload WARs, and follow recorded hours to the PEF and Narrative Report.
- [ ] **Employer:** Submit separate company and representative evidence. Recruit only after both approvals. Manage postings and applications, and make offers. Keep school signatures and OJT decisions outside Employer access.
- [ ] **Company Auditor:** Review company and representative requests separately. Audit evidence reads. Allow only the assigned auditor to decide. Keep student OJT files outside Auditor access.

## Shared acceptance

- [ ] Test both placement routes from setup to adviser acceptance of the Narrative Report.
- [ ] Test returned folders, signed WAR revisions, duplicate uploads, hours corrections, target increases, and adviser reassignment.
- [ ] Test server-side access for all five roles. Check private files, private drafts, company membership, and consent before application file sharing.
- [ ] Verify current Terms acceptance and keep the Privacy Notice and help route accessible without acceptance.
- [ ] Verify audits, notifications, reports, migrations, seed data, lint, types, and tests.
- [ ] Check the five role journeys and the mobile WAR entry and review layouts.

## Decisions and pilot gates

- Use the [LCC workflow](docs/shared/lcc-ojt-workflow.md) and its linked role workflows when older screens or statuses differ.
- An outside company does not need a company account or auditor approval for an adviser to clear a student.
- A WAR draft never counts toward recorded hours. One placement and reporting week can contribute one signed total.
- Do not guess an hours target. Use 430 hours for BSIS. Keep the PEF and Narrative Report acceptance closed if the applicable target is unknown.
- Keep official form versions, school contacts, and legal approval as [pilot gates](docs/shared/privacy-and-terms.md). Do not publish draft legal text or seed real records.
- The school supplies `SCHOOL_PRIVACY_NOTICE_URL` and `SCHOOL_PRIVACY_REQUEST_URL`. These public links do not need a Catalyst session or Terms acceptance.
- Store program targets and recorded WAR hours as integer minutes. Compare them without rounding for the PEF and Narrative Report.
- Both placement routes use adviser clearance. Keep the application link on the portal clearance. Leave the legacy Application link on Placement empty.
- Keep sample Terms and unconfirmed program targets out of the production seed.
- On first sign-in, use the current effective Terms. Later nonmaterial updates do not need a new acceptance. An outstanding material change still needs acceptance of the current text.
- Scope every file operation to its application record. Do not offer direct access by storage key.
- Gap answer, employer program list: the posting form reads `internships.listPostingPrograms` under the `posting:create` grant. It returns the code, the name, and the id only. The hours target stays school-internal, so the permissions matrix needs no new row.
- Gap answer, auditor history: an open unclaimed request is readable by an authorised auditor with a logged read. A closed request is readable by its assigned auditor only. A conflicting auditor reads neither.
- Gap answer, admin OJT status filter: the docs ask for a program, term, or OJT status filter. `OjtAggregateFilter` carries the program and the term only, so a status filter is still open.

## Verification record

- The development database now runs all 12 migrations after a reset and a reseed. The old checkout test database was dropped. The suite runs on fresh names.
- Browser checks passed on real seeded rows: the Student dashboard, the Student records PEF gate, the Adviser weekly report queue, the Employer company checks, the Auditor queue, the Admin report and its CSV, and the Admin placement handover.
- The Adviser recorded 40 h on a signed report. The Student total moved to 120 h of 430 h, and one `student_war_recorded` notice queued.
- The Admin home runs one daily job action (`1f972e9`). It expires a past offer and delivers the queued notices. The app holds no timer, so an outside schedule calls that action once a day.
- The browser run left two dev-only changes: placement `563efedf` handed to Elena Ramos, and 40 h recorded on Maria's week 7. `bun run db:seed` restores the seed rows.
- The Student, Adviser, and Employer dashboards read the delivered notices through one card: the subject, the related record type, the time, and a mark-read control (`a68f144`). A browser check marked the recorded-hours notice as read.

- Integrated `fff04fb` (portal reads and the template lifecycle), `55f54f5` (marketplace screens), and `41200e4` (verified upload, offer id, employer program choices) on `feat/lcc-five-role-release`. `bun run check` and `bun run check-types` passed, at 0 Svelte errors.
- A private upload now checks the stored bytes and the session owner before the file becomes ready. A resume, an endorsement, a clearance file, a signed WAR, and a Narrative Report are stored through one helper.
- The marketplace apply flow, the offer answer, and the offer withdrawal are wired end to end in code. Browser checks are still open.
- Retired the Admin completion override and the evaluation reopen (`ccefa60`). The Employer grants for the weekly report, the Narrative Report, the completion decision, MOA, accreditation, and time entry are gone (`aec9ba8`).
- A fresh database applies all 12 migrations. The old checkout test database `catalyst_test_24ae423a` holds a failed migration and needs a drop before it can run again. That drop needs approval. The suite runs as `catalyst_test_release1` until then.
- Open: the Admin reports screen still shows legacy record counts. It must use `reporting.readOjtAggregate` with a program, term, or OJT status filter, and the same totals in the screen and the CSV, with no student progress and no file links.
- The Employer company profile, the two evidence uploads, and the audited applicant file reads are wired (`57e7d75`, `c8cb7dd`).
- The Admin report uses `readOjtAggregate` with the program, term, and OJT status filters, and the CSV calls `exportOjtAggregate` with the same filter (`beb10d4`, `c8cb7dd`). The legacy report pages are gone.
- A clearance folder needs the signed acceptance, the sealed MOA, and the sealed SCR. Each file must belong to the student, be ready, and hold the expected type (`3da0f5a`).
- One journey test walks the portal route from apply to Narrative acceptance, and one correction test keeps the returned WAR history (`5859bfe`).
- Open: the Admin live-placement handover and the signed WAR revision history read are in progress in the backend lane.
- The Employer asks to join a company and reads the hosted students through nine narrow fields (`3a590a2`). The false supervisor-evaluation controls are gone.
- The Admin placement list and detail reach every placement, including one that came from a clearance (`375bedf`). The Admin ends or hands over a live placement with a reason.
- The older move action and its contract are gone, so one action moves a placement.

- Vitest: 32 tests passed across the Terms policy and existing web unit tests. These tests did not use a database.
- `bun run check` and `bun run check-types` passed with the Terms, privacy, and database changes. The native element check found no new sites across 78 Svelte files.
- Database worker commit `289401c` is on the integration branch. The worker reported migration checks and 11 invariant checks on isolated local data. No migration ran against the integration branch database.
- Terms persistence tests exist. Database and browser checks must still verify the Terms gate and acceptance record.
- A working screen or schema does not count as a complete role journey. Test each hand-off with synthetic records.

### Test evidence for the release head

- The full suite ran on a fresh database (`catalyst_test_verify1`). Result: 264 of 264 tests passed in 28 files. No test failed, none was pending, and none was a todo. The JSON report is the record.
- 21 of the 28 files open a real Postgres database. The harness starts a transaction, calls the public facade, and rolls it back. The other 7 files are unit tests.
- The harness applies all 12 migrations to a fresh database before any test.
- The browser suite ran on a production build and preview server, against a migrated and seeded e2e database. Result: 52 of 52 passed in about 2 minutes.
- The browser suite covers the Admin screens and the five role guards. Each seeded role reaches its own workspace, each role gets 403 on another workspace, and an anonymous visit lands on the login page.
- Stale specs were repaired in `ee2c97d`: the navigation landmark name, the OJT report route, the membership screen that holds no decision, and the section-course roster card. The role guards were added in `a6673a8`.
- No test covers these paths, so a release claim must not rest on the suite for them: the object store upload and download, the email transport, the SvelteKit `load` and `action` functions as units, and the oRPC client.

### Module coverage audit

- Every actor-driven use case in the twelve modules now holds a database-backed test. The count went from 104 of 161 to 161 of 161.
- The audit found six scope and state defects, and each one is fixed:
  1. A student read another program's posting by id, and a draft posting of the own program. `getPosting` now reuses the list rule.
  2. The Student held no delete grant for a weekly report, so the draft delete action could never run.
  3. The draft delete removed the report before the draft, so the database key rule refused it.
  4. The placement reads ignored the record scope, so a student read another placement by id.
  5. The company read ignored the record scope, so any role read any company by id.
  6. The student record reads ignored the role scope, so an adviser and a student read the whole active roster.
- The permissions matrix now names the draft delete for the Student weekly report. It already named the rest of the rules.
- New test files: `documents-access`, `posting-read`, `own-notices`, `placements-reads-and-deletes`, `academics-structure`, `organizations-verification-reads`, `students-identity-reporting-applications`.

### Browser coverage audit

- Before this pass, the browser suite covered the Admin screens and the five role guards. It covered no Student, Adviser, Employer, or Auditor journey.
- All 41 role routes now hold a browser test, plus the Admin release actions. The suite passes at 85 of 85 in about 3 minutes on a production build.
- The seed now holds the records that the journeys need: one clearance folder that waits for a decision, one live placement for the handover, three WAR weeks (draft, in review, recorded at the target), one Narrative Report in review, one open recruitment request, one published PEF, and a second adviser.
- Each role spec acts on its own student, so a test does not disturb another test. Maria keeps the student file, Rico the adviser file, Marco the employer file, and the review request the auditor file.
- The audit found three defects, and each one is fixed:
  1. `/student/war/[id]` answered 500 for every week. The editor passed a nested `days` value to superForm without the `json` data type.
  2. An auditor approval with no reason failed at the database. The submission check demanded a reason on every decision. A new migration asks for a reason only on a return or a rejection.
  3. The review decision read the auditor name through the outer client while its transaction held the connection.
- Still outside the browser suite: a real file upload and a signed download, because both call the object store. The specs assert the link and never click it.
- The enhanced form submit does not paint the Admin banner in the preview, so the two Admin write tests post the action form directly. The server action and the copy are proven. The banner paint stays open.

### Notice email

- The notification table held the rows and the dashboard card read them.
- No code sent the rows. `recordNoticeDelivery` had no caller, so no email left the app.
- `sendQueuedNotices` now sends each queued row through the `NoticeMailer` port.
- It refuses a bad address without a send and records the reason on the row.
- The web app provides the Gmail transport. Unconfigured SMTP records a real failure, not a false sent.
- The Admin daily job drains the outbox, then sends, then reports sent and failed counts.
- Five database tests cover the send, the refusal, the bad address, the queued filter, and the outbox drain.
- `packages/core/test/notice-email.test.ts` passes, and the full suite passes 374 of 374 in 125 files.
- The browser suite proves the in-app card on the student home.
- Open: real Gmail needs `SMTP_USER` and `SMTP_PASSWORD` in `apps/web/.env.local`. Only the school holds them.
