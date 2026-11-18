# Employer Decision Log, Part A

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## First decisions

### EMP-D-001 Employer purpose and success measure

ID: EMP-D-001

Topic: Employer purpose and success measure

Question asked: What purpose does the Employer role serve, and how does the school measure success?

Decision: The employer owns the company record, the postings, the application review, and the hours approval for the own placements. Success means no application waits more than five school days for an employer answer.

Reason: A posting-only employer leaves the hours and the completion with no owner. An official grade conflicts with the adviser evaluation. The five-day measure gives the queue one number.

Alternatives considered: B, postings only. C, the placement grade.

Affects: BR-067, EMP-WF-002

Source: none

Date: 2026-11-18

Status: Confirmed

### EMP-D-002 The company account

ID: EMP-D-002

Topic: The company account

Question asked: How does an employer get an account and a company?

Decision: The employer registers one account with one email. The employer creates one company or asks to join an existing company. The admin approves the account and the membership.

Reason: It matches the membership rule. An admin-created company puts the data entry on the school. A company code needs an issue step.

Alternatives considered: B, the admin creates both. C, a company code.

Affects: BR-068, BR-021, ADM-D-014

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-003 The company evidence

ID: EMP-D-003

Topic: The company evidence

Question asked: Who uploads the company evidence, and who decides it?

Decision: The employer uploads the business licence, the registration, and the signed MOA. The auditor decides each item inside the accreditation case. A posting needs a valid MOA and a valid accreditation.

Reason: ADM-D-002 gives the decision to the auditor. The employer holds the files. The posting gate needs both records.

Alternatives considered: B, the MOA only. C, the admin uploads.

Affects: BR-069, BR-070, XR-001, XR-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-004 The posting rules

ID: EMP-D-004

Topic: The posting rules

Question asked: When can the employer publish, edit, close, and reopen a posting?

Decision: The employer creates a draft. The employer publishes when the MOA and the accreditation are valid. The employer edits before the first application, closes with a reason after it, and reopens before the deadline.

Reason: The gate keeps an unaccredited company out. The edit rules keep the application queue honest. A free edit changes the terms after a student applied.

Alternatives considered: B, publish and edit at any time. C, the admin publishes.

Affects: BR-071, BR-070, EMP-WF-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-005 The company fields

ID: EMP-D-005

Topic: The company fields

Question asked: Which company fields does the school need at registration?

Decision: The company record holds eight fields: name, address, contact name, contact email, industry, website, description, and contact phone. The contact phone, the website, and the description can stay empty.

Reason: The school needs a contact and an industry. Three fields lose the contact person. Every field needed blocks a company with no website.

Alternatives considered: B, three fields. C, every field.

Affects: BR-072, BR-073, EMP-OQ-001

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-006 The posting fields

ID: EMP-D-006

Topic: The posting fields

Question asked: Which posting fields does the school need, and which slot rules apply?

Decision: The posting holds nine fields: title, description, slots, conditions, location, work mode, start date, end date, and deadline. The slots start at 1. The filled count never passes the slots.

Reason: It gives the student the work terms and the employer a filled count. Three fields hide the terms. No deadline leaves the posting open with no end.

Alternatives considered: B, three fields. C, no deadline.

Affects: BR-074, BR-075, EMP-OQ-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-007 The document terms

ID: EMP-D-007

Topic: The document terms

Question asked: Which file types and which size apply to the company documents?

Decision: A company document or a MOA is a PDF, JPG, or PNG of at most 10 MB. The system scans each file and blocks a download until the scan is clean.

Reason: It matches the archive and protects the reader. Any file type accepts a harmful file. PDF only with no size limit accepts a huge file.

Alternatives considered: B, any type. C, PDF only, with no limit.

Affects: BR-076, EMP-OQ-003

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-008 The applicant view

ID: EMP-D-008

Topic: The applicant view

Question asked: Which applicant documents can the employer read?

Decision: The employer reads the resume and the cover letter for the own postings only.

Reason: The employer needs both to choose. The resume alone drops the student letter. A summary hides the evidence.

Alternatives considered: B, the resume only. C, a summary.

Affects: BR-077, EMP-OQ-008

Source: none

Date: 2026-11-18

Status: Confirmed
