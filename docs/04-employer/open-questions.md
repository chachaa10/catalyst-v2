# Employer Open Questions

Role: Employer
Last updated: 2026-11-25
Status: Confirmed

## 1. How to read a question

- Each question holds the topic, the detail, the owner, and the effect of a late answer.
- A question moves to section 4 when the school answers it.
- A risk in section 5 names the chance and the effect.

## 2. Question index

| ID | Topic | Status |
| --- | --- | --- |
| [EMP-OQ-001](#emp-oq-001-the-company-fields) | The company fields | Answered |
| [EMP-OQ-002](#emp-oq-002-the-posting-fields) | The posting fields | Answered |
| [EMP-OQ-003](#emp-oq-003-the-document-terms) | The document terms | Answered |
| [EMP-OQ-004](#emp-oq-004-a-membership-switch-with-live-work) | A membership switch with live work | Answered |
| [EMP-OQ-005](#emp-oq-005-the-supervisor) | The supervisor | Answered |
| [EMP-OQ-006](#emp-oq-006-the-employer-first-password) | The employer first password | Answered |
| [EMP-OQ-007](#emp-oq-007-a-rejected-case-returns) | A rejected case returns | Answered |
| [EMP-OQ-008](#emp-oq-008-the-applicant-documents) | The applicant documents | Answered |

## 3. Open questions

- Who checks and records details for an unlisted company with no Employer account? Settle the intake owner in the Admin role review.
- What evidence does the school accept for host types outside the standard DTI and SEC paths? Settle this with the school during the Company Auditor review.
- How does the auditor send a registration document back for correction? Settle the case steps in the Company Auditor review.

## 4. Answered questions

### EMP-OQ-004 A membership switch with live work

Answer: The switch waits while a live placement exists. The employer finishes the placement first, or the admin ends it with a reason.

Decision: [EMP-D-009](./decision-log-b-applications-and-placement.md#emp-d-009-the-membership-switch)

Date: 2026-11-18

### EMP-OQ-005 The supervisor

Answer: The supervisor holds no account. The employer names the supervisor and approves the hours.

Decision: [EMP-D-010](./decision-log-b-applications-and-placement.md#emp-d-010-the-supervisor)

Date: 2026-11-18

### EMP-OQ-006 The employer first password

Answer: The employer sets the password at registration. The admin approves the account before the first use.

Decision: [EMP-D-011](./decision-log-b-applications-and-placement.md#emp-d-011-the-employer-password)

Date: 2026-11-18

### EMP-OQ-007 A rejected case returns

Answer: The auditor returns unclear or incomplete evidence with a reason. The submitter corrects it in the same Review Request. Admin does not reopen it.

Decision: [EMP-D-012](./decision-log-b-applications-and-placement.md#emp-d-012-a-rejected-case)

Date: 2026-11-18

### EMP-OQ-001 The company fields

Answer: The company record holds eight fields: name, address, contact name, contact email, industry, website, description, and contact phone. The contact phone, the website, and the description can stay empty.

Decision: [EMP-D-005](./decision-log-a-company-and-posting.md#emp-d-005-the-company-fields)

Date: 2026-11-18

### EMP-OQ-002 The posting fields

Answer: The posting holds nine fields: title, description, slots, conditions, location, work mode, start date, end date, and deadline. The slots start at 1. The filled count never passes the slots.

Decision: [EMP-D-006](./decision-log-a-company-and-posting.md#emp-d-006-the-posting-fields)

Date: 2026-11-18

### EMP-OQ-003 The document terms

Answer: A company document or a MOA is a PDF, JPG, or PNG of at most 10 MB. The system scans each file before a download.

Decision: [EMP-D-007](./decision-log-a-company-and-posting.md#emp-d-007-the-document-terms)

Date: 2026-11-18

### EMP-OQ-008 The applicant documents

Answer: The employer reads the resume and adviser-signed endorsement letter for its own postings only. See [BR-077](../shared/business-rules-b-academics.md#br-077-applicant-documents).

Decision: [EMP-D-008](./decision-log-a-company-and-posting.md#emp-d-008-the-applicant-view)

Date: 2026-11-18

## 5. Risks for this role

Risk: One employer holds two companies. The membership rule limits access to one.

Risk: A company can lose its last representative. Live placements can continue with signed company proof (EMP-D-016).

Risk: The company evidence sits with the employer and the decision with the auditor. A missing item blocks the posting.
