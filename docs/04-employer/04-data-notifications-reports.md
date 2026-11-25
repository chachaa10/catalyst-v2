# Employer Data, Notifications, and Reports

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. Data this role enters

### Company

| Field | Needed | Note |
| --- | --- | --- |
| Name | Yes | The system blocks a duplicate name and address (BR-024) |
| Address | Yes | - |
| Contact name | Yes | - |
| Contact email | Yes | - |
| Contact phone | No | Can stay empty (BR-073) |
| Industry | Yes | - |
| Website | No | Can stay empty (BR-073) |
| Description | No | Can stay empty (BR-073) |

### Posting

| Field | Needed | Note |
| --- | --- | --- |
| Title | Yes | - |
| Description | Yes | - |
| Slots | Yes | At least 1 (BR-075) |
| Conditions | No | - |
| Location | Yes | - |
| Work mode | Yes | Onsite, remote, or hybrid |
| Start date | Yes | - |
| End date | Yes | - |
| Application deadline | Yes | - |

### Decisions

| Field | Needed | Note |
| --- | --- | --- |
| Time entry decision | Yes | Approve or reject |
| Reject reason | Yes | The student reads it |
| Close reason | Yes | BR-071 |
| Offer deadline | Yes | The default is 5 working days |

## 2. Data this role views

The own company, the memberships, the documents, the own postings, the applications, the placements, the time entries, and the evaluations of the own company.

The resume and signed endorsement letter of the company’s own applicants (BR-077).

## 3. Field rules

- A company file sits on the company record, and the case points to the same file (BR-096).

- One active company membership for each employer (BR-021).
- The system blocks a duplicate company name and address (BR-024).
- Eligibility for conditional recruitment follows [BR-070](../shared/business-rules-b-academics.md#br-070-posting-gate). A valid MOA and accreditation still control clearance to start.
- No edit after the first application (BR-071).

## 4. Notifications

The employer receives these notices by email.

| Notice | When |
| --- | --- |
| New application | The student applies |
| Offer answer | The student accepts or declines |
| Time entry submitted | The student submits an entry |
| Weekly report submitted | The student uploads a report |
| Completion confirmed | The adviser confirms the completion |
| Account decision | The admin approves or rejects the account |

## 5. Reports and records

The company engagement report shows the own company (BR-005).

Open: the columns and the filters.

## 6. Export and print

Open.

## 7. Audit trail

Each state change writes one audit row (BR-029).

## 8. Open questions

- EMP-OQ-004: what happens to a live placement when the membership is revoked?
- EMP-OQ-005: does the supervisor hold an account?
- EMP-OQ-006: what is the employer first password rule?
- EMP-OQ-007: how does a rejected case return to the employer?
