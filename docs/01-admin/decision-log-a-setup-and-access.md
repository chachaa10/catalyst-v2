# Admin Decision Log, Part A

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## Decisions D-001 to D-008

### ADM-D-001 Admin purpose and success measure

ID: ADM-D-001

Topic: Admin purpose and success measure

Question asked: What purpose does the Admin role serve, and how does the school measure success?

Decision: The admin owns school setup and the exception path. Success means no record waits more than two school days for an admin decision.

Reason: Option B and option C leave the exception path with no owner. A setup-only role or a policy-only role cannot clear a blocked record. The two-day measure gives the role one testable number.

Alternatives considered: B, a data entry role measured by record completeness. C, a policy-only role measured by the permission matrix and the term calendar.

Affects: ADM-D-002, ADM-D-003, ADM-D-004, BR-001

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-002 MOA and company document owner

ID: ADM-D-002

Topic: MOA and company document owner

Question asked: Does the admin or the auditor decide the MOA and the company documents?

Decision: The auditor decides the MOA and each company document inside the accreditation case. The admin approves the company account only.

Reason: One decision owner per evidence item. The auditor holds the case, the reason field, and the accreditation result. Two owners give no clear answer at audit.

Alternatives considered: B, the admin decides both items. C, either role decides and the later decision wins.

Affects: XR-001, XR-002, BR-001, BR-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-003 Admin account count and recovery

ID: ADM-D-003

Topic: Admin account count and recovery

Question asked: How does the school replace or recover an admin account?

Decision: An existing admin invites a replacement from the admin screen. The system keeps at most two active admin accounts. The setup command resets a lost admin account when no active admin can sign in.

Reason: It keeps the two-admin cap. It keeps each action named, and it removes a deploy step for routine staff changes. The setup command covers the case where both admins lose access.

Alternatives considered: A, keep two accounts and use the setup command for each change. C, allow any number of admins.

Affects: XR-003, BR-003, BR-004, ADM-OQ-001

Source: archive/decisions.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-004 Report set

ID: ADM-D-004

Topic: Report set

Question asked: Which report list governs the build?

Decision: The system provides five reports. The names are student progress, company engagement, adviser workload, accreditation and compliance, and admin global.

Reason: The five names follow the five roles and the school goals. The build note names record types, not questions. The columns can change per role.

Alternatives considered: B, the six build reports. C, decide the reports after the four role interviews.

Affects: XR-004, BR-005

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-005 Permission matrix shape

ID: ADM-D-005

Topic: Permission matrix shape

Question asked: What does a permission row hold, and what can the admin change?

Decision: The matrix uses a fixed list of resource and action names. The admin sets each pair on or off for each role. A new name needs a design change.

Reason: The school fixes the five roles, so the names come from the design. A free text name breaks the audit trail and the server check. A screen switch is too coarse for one screen with a view and three decisions.

Alternatives considered: B, the admin adds a resource name and an action name. C, one switch for each screen.

Affects: BR-006

Source: archive/decisions.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-006 Student sign-in and email

ID: ADM-D-006

Topic: Student sign-in and email

Question asked: What does a student type at sign-in, and when does the school need an email?

Decision: The student signs in with the student ID. The import record carries one email for notices. The student ID and the email each stay unique.

Reason: The student ID is the school identifier and every student knows it. The email is the notice address. An email-only sign-in fails for a student with no email.

Alternatives considered: B, email sign-in. C, either identifier at sign-in.

Affects: XR-006, XR-007, BR-007, BR-008

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-007 Section code

ID: ADM-D-007

Topic: Section code

Question asked: Does the section hold the year level, or does the code carry it?

Decision: The section code holds the program code, the year level, and the section letter. The section record stores the year level. A student stays in the section of the enrollment after a year-level change.

Reason: The code stays readable and matches the school sheets. A stored year level ends the hidden value. The enrollment keeps the history.

Alternatives considered: B, the code holds the program and the letter only. C, the code drops the year level.

Affects: XR-008, BR-009, BR-010

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-008 OJT mapping and hours source

ID: ADM-D-008

Topic: OJT mapping and hours source

Question asked: Which year level takes OJT1 or OJT2, and who owns the default minutes?

Decision: OJT1 belongs to year 3 and OJT2 to year 4. The practicum course holds the default minutes. The program holds no hour value.

Reason: One owner for the number. One mapping for the year. A per-student choice adds a decision and an error path.

Alternatives considered: B, the program holds the minutes. C, the admin picks the course for each student.

Affects: XR-009, XR-010, BR-011, BR-012

Source: archive/requirements.md

Date: 2026-11-18

Status: Revised. Replaced by [ADM-D-037](decision-log-d-records-and-schedules.md#adm-d-037-one-ojt-course).

