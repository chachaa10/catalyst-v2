# Non-Functional Design

Scope: shared (Part A12)
Last updated: 2026-11-18
Status: Draft

## 1. Targets

| Measure | Target |
| --- | --- |
| Page load | Under 2 seconds on the school network |
| Server response | Under 300 ms for a page |
| Report | Under 1 second |
| Audit query | Under 2 seconds |
| Uptime | 99.5% each month |
| Backup | Daily, with a restore to any minute in the last 7 days |
| Restore test | Each quarter |
| Pilot load | 500 students and 100 companies |
| Adviser queue | 100 reports stays usable |
| Accessibility | WCAG 2.1 AA |

## 2. Load and scale

- The pilot holds 500 students and 100 companies.
- The schema and the indexes hold 10 times the pilot.
- A large list shows 50 rows on a page. The next page starts after the last row.
- The reports read a read model.
- The file store holds the bytes. The database holds the metadata.
- The outbox drains each minute in a batch of 50.

## 3. Availability and backup

- The target is 99.5% each month. The allowed downtime is about 3.6 hours each month.
- A maintenance window sits on Sunday 00:00 to 02:00 school time.
- Neon holds the daily backup and the 7-day restore window.
- The bucket holds the files. The key is unique, so an upload never overwrites a file.
- A quarterly test restores the database and one file to a test environment.
- A failed restore test is an incident.

## 4. Performance rules

- An index sits on each foreign key and each filter column.
- A list query holds a limit and a page key.
- A count query reads the read model, not the live table.
- A report query reads the read model.
- A page holds one main query and at most three small queries.
- The query loads the rows in one call. No loop of queries.
- The audit write shares the transaction of the change.
- The audit read uses the target index.
- The outbox drain holds a batch of 50.
- The notice queue holds a batch of 50 each minute.

## 5. Accessibility

- WCAG 2.1 AA.
- A label for each field. An error text linked to the field.
- A focus ring. The keyboard path reaches each action.
- A status uses text and colour.
- A table holds a caption and a header row.
- A dialog traps the focus and returns it.
- The text contrast is at least 4.5 to 1.
- The page works at 200% zoom.
- A motion respects the reduced-motion setting.

## 6. Devices and browsers

- The last two versions of Chrome, Edge, Firefox, and Safari.
- A phone at 360 px width. A desktop at 1280 px.
- The student and the employer use a phone. The admin uses a desktop.
- The browser opens the PDF.
- The first release holds no native app.

## 7. Observability

- One log line for each request.
- The line holds the request id, the module, the use case, the actor ID, the role, the outcome, and the duration.
- A failed request holds the error code, not the stack trace.
- The provider holds the function logs. The database holds the audit.
- A daily check reads the failed notices and the failed outbox events.
- The admin home shows the failed notice count.
- An alert goes to the support address when the outbox holds 10 failed events in a row.

## 8. Open questions and risks

- SYS-OQ-112: Answered. The school confirmed the Singapore region on 2026-11-18.
- Risk: 99.5% depends on the provider. A provider incident breaks the target.
- Risk: The Gmail cap limits the notice volume. The queue spreads a batch.
- Risk: A 2-second page on a phone network is hard. The page holds a small payload.
- Risk: The restore test needs a test environment. The school must name the owner.
