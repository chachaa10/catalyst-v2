# Plan Change Requests

Scope: shared (all parts)
Last updated: 2026-11-18
Status: Draft

## 1. How to raise a request

- A request names the planning item and the current text.
- A request names the change and the reason.
- The school confirms or rejects the request.
- A confirmed request governs the design. The planning file stays unchanged.
- A rejected request leaves the plan in force.

## 2. Open requests

None.

## 3. Confirmed requests

### PCR-001 Remove the malware scan from the first release

Status: Confirmed.

Raised: 2026-11-18.

Owner: The school.

Planning items: BR-076 and BR-094. The acceptance lines in EMP-US-004 and AUD-US-002.

Current text:

> A company document or a MOA is a PDF, JPG, or PNG of at most 10 MB, and the system scans it before a download. (BR-076)
>
> The weekly report is one PDF of at most 10 MB, and the system scans it. (BR-094)

Requested change: Remove the malware scan. The system checks the file type and the size. A download opens at once. The file never shows inline.

Reason: The school skips the scan service in the first release.

Effect: BR-076 and BR-094 lose the scan clause. The design holds no scan state. The risk of a malicious file stays.

Controls that remain: an allowlist of PDF, JPG, and PNG. A real-type check. A 10 MB cap. A forced download. No inline display.

Design items affected: A7, SYS-DD-004, and the file screens of each role.

Confirmation: The school chose option 2 on 2026-11-18.

### PCR-002 Add an employer expiry warning

Status: Confirmed.

Raised: 2026-11-18.

Owner: The school.

Planning items: BR-107. The employer notice list.

Current text:

> The employer receives six notices by email: a new application, an offer answer, a time entry, a report, a completion, and an account decision. (BR-107)

Requested change: Add a seventh notice: an expiry warning 30 days before a MOA or an accreditation end date.

Reason: The employer owns the MOA upload. A warning to the admin and the auditor leaves the employer without the chance to act.

Effect: The employer notice count becomes seven. The notification design adds N-EMP-07.

Design items affected: A6 and SYS-DD-010.

Confirmation: The school chose to add the warning on 2026-11-18.

## 4. Rejected requests

None.
