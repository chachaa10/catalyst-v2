# Business Rules, Part B

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

## 1. Academic structure rules

### BR-009 Section code format

The section code holds the program code, the year level, and the section letter.

Source: ADM-D-007. Affects: XR-008, ADM-US-003. Date: 2026-11-18.

### BR-010 Student keeps the section

The section record stores the year level, and a student stays in the section of the enrollment.

Source: ADM-D-007. Affects: XR-008, STU-US-002. Date: 2026-11-18.

### BR-011 OJT year mapping

One OJT course belongs to each program. The program sets the OJT year. BS Civil Engineering is year 3. All other programs are year 4.

Source: ADM-D-037. Affects: XR-009, ADM-US-002, ADM-US-003, ADM-US-004. Date: 2026-11-18.

### BR-012 Program hours target

One school-approved hours target applies to each program. Any adviser assigned to that program can change it for students who did not complete OJT.

Source: [ADM-D-039](../01-admin/decision-log.md#adm-d-039-program-hours-target). Affects: XR-010, ADV-WF-002. Date: 2026-11-25.

### BR-013 Active term accepts new records

Only an active term accepts a new posting, a new application, and a new placement.

Source: ADM-D-009. Affects: XR-014, ADM-WF-001. Date: 2026-11-18.

### BR-014 Closed term keeps work open

A closed term blocks a new record and keeps hours, reports, evaluations, and completion open for a placement that started in the term.

Source: ADM-D-009. Affects: XR-014, ADM-EC-003. Date: 2026-11-18.

### BR-015 Adviser change applies to new placements

A section course adviser change applies to new placements only, and the admin can move one placement to a new adviser with a reason.

Source: ADM-D-010. Affects: ADM-EC-002. Date: 2026-11-18.

### BR-016 One row per student ID

The student import accepts one row per student ID, and a duplicate row fails.

Source: ADM-D-011. Affects: ADM-EC-004. Date: 2026-11-18.

### BR-017 Re-import updates the record

A second student import updates the name and the contact data, and a new section course assignment withdraws the old enrollment.

Source: ADM-D-011. Affects: ADM-OQ-004. Date: 2026-11-18.

### BR-019 One active term

The school holds one active term at a time.

Source: ADM-D-013. Affects: ADM-OQ-005, ADM-WF-001. Date: 2026-11-18.

### BR-026 Student record fields

A student record holds the student ID, the name parts, the year level, the program, the section course, and one email. The middle name and the extension name can stay empty.

Source: ADM-D-020. Affects: ADM-EC-004. Date: 2026-11-18.

## 2. Posting and application rules

### BR-052 Four eligibility facts

A student can apply when four facts hold: an active term, one section course, a matching year level, and no live placement.

Source: STU-D-002. Affects: XR-009. Date: 2026-11-18.

### BR-053 One application per posting

One active application for each posting and student, and a withdrawal before acceptance frees the slot.

Source: STU-D-003. Affects: STU-EC-004. Date: 2026-11-18.

### BR-054 The offer answer

The student accepts or declines an offer, the employer extends the deadline once, and an expired offer returns the application to the shortlist.

Source: STU-D-004. Affects: STU-EC-003. Date: 2026-11-18.

### BR-070 Posting gate

A company and its representative need Company Auditor approval to recruit in Catalyst. Adviser placement clearance is a separate decision.

Source: [LCC OJT workflow](lcc-ojt-workflow.md). Affects: EMP-WF-002. Date: 2026-11-25.

### BR-071 Posting lifecycle

The employer edits a posting before the first application, closes it with a reason after it, and reopens it before the deadline.

Source: EMP-D-004. Affects: EMP-WF-002. Date: 2026-11-18.

### BR-082 Interview record

The interview record holds a date, a time, a mode, a location, and a note, and the interview moves the application to the interview state.

Source: EMP-D-013. Affects: EMP-US-011. Date: 2026-11-18.

### BR-083 Offer withdrawal

The employer withdraws an offer before acceptance with a reason, the application returns to the shortlist, and the slot frees.

Source: EMP-D-014. Affects: EMP-US-013. Date: 2026-11-18.

### BR-074 Posting fields

The posting holds the title, the description, the slots, the conditions, the location, the work mode, the start date, the end date, and the deadline.

Source: EMP-D-006. Affects: EMP-OQ-002. Date: 2026-11-18.

### BR-075 Slot count

The slots start at 1, and the filled count never passes the slots.

Source: EMP-D-006. Affects: EMP-OQ-002. Date: 2026-11-18.

### BR-076 Document terms

A company document or MOA file can be PDF, JPG, or PNG up to 10 MB. Check file type, size, and access before download. The first release does not scan for malware.

Source: EMP-D-007. Affects: EMP-OQ-003. Date: 2026-11-18.

### BR-077 Applicant documents

The employer reads the resume and adviser-signed endorsement letter for its own postings only. A cover letter is not a condition to apply.

Source: EMP-D-008. Affects: EMP-OQ-008. Date: 2026-11-18.

### BR-055 No application cap

No cap applies to open applications. Acceptance of one offer withdraws the other open applications. Adviser clearance still controls the start.

Source: STU-D-005. Affects: STU-EC-005. Date: 2026-11-18.

### BR-056 Posting fields

The posting shows the title, the description, the company, the location, the work mode, the dates, the slots, and the application deadline.

Source: STU-D-006. Affects: STU-OQ-002. Date: 2026-11-18.

### BR-057 One reapply

A student can apply again to the same posting once, and a second withdrawal blocks a third try.

Source: STU-D-007. Affects: STU-OQ-003. Date: 2026-11-18.
