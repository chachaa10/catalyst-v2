# Employer Rules, Permissions, and Notifications

Role: Employer
Last updated: 2026-11-18
Status: Draft

## 1. Rule enforcement

| Rule | Check | Where | On break |
| --- | --- | --- | --- |
| BR-067 | The employer owns the company work | Every action | The row is absent |
| BR-068 | One account, one email, then a company or a join | Registration | "Enter a valid email." |
| BR-069 | The licence, the registration, and the signed MOA | Document upload | The case submit blocks |
| BR-070 | A posting needs a valid MOA and accreditation | Publish | "The company holds no valid accreditation." |
| BR-071 | Edit before the first application. Close with a reason | Posting detail | The edit blocks |
| BR-072 | The company holds eight fields | Company form | The needed fields block |
| BR-073 | Phone, website, and description are optional | Company form | - |
| BR-074 | The posting holds nine fields | Posting form | The needed fields block |
| BR-075 | The slots start at 1. Filled never passes slots | Posting and offer | The offer blocks |
| BR-076 | PDF, JPG, or PNG of at most 10 MB | Document upload | "The file is larger than 10 MB." |
| BR-077 | The employer reads the resume and the cover letter for the own postings | Application detail | The file is absent |
| BR-078 | A membership switch waits for a live placement | Membership | The save blocks |
| BR-079 | The supervisor holds no account | Placement detail | The supervisor stays a name |
| BR-080 | The employer sets the password. The admin approves | Registration | The waiting page shows |
| BR-081 | A rejected case returns after the admin reopens it | Case | The case stays rejected |
| BR-082 | The interview record holds five fields | Interview form | The needed fields block |
| BR-083 | The offer withdraw needs a reason | Offer | "The reason is needed." |
| BR-096 | The evidence sits on the company. The case points to it | Document and case | The file is not copied |
| BR-107 | Seven employer notices | Notice design | The notice is missing |

## 2. Permissions applied

| Screen | View | Create | Edit | Approve | Hidden or disabled |
| --- | --- | --- | --- | --- | --- |
| Home | Own company | - | - | - | A pending account sees the waiting page |
| Company profile | Own | Company | Before the accreditation | - | The edit hides after approval |
| Membership | Own | Join request | - | - | A second active membership is absent |
| Documents | Own | Upload | - | - | The decision control is absent |
| Case | Own | Case | Evidence after a reopen | - | The decision control is absent |
| Postings | Own | Posting | Before the first application | Publish, close, reopen | The edit hides after the first application |
| Applications | Own postings | - | Review | Reject | Another company is absent |
| Application detail | Own | - | State | Offer, withdraw | The student email and ID are hidden |
| Placements | Own company | - | - | - | Another company is absent |
| Time entry decision | Own placement | - | - | Approve, reject | The edit after a decision is hidden |
| Evaluation | Own placement | Evaluation | Draft | - | The form locks after submit |
| Completion | Own placement | - | - | Confirm | The button is disabled before the evaluation |
| Report | Own company | - | - | - | The export needs `report: export` |

The employer never edits a student record, a time entry after the decision, or the company evidence after the case decision.

## 3. Notifications received

| Event | When | Template |
| --- | --- | --- |
| New application | The student applies | N-EMP-01 |
| Offer answer | The student accepts or declines | N-EMP-02 |
| Time entry submitted | The student submits an entry | N-EMP-03 |
| Weekly report submitted | The student uploads a report | N-EMP-04 |
| Completion confirmed | The adviser confirms | N-EMP-05 |
| Account decision | The admin approves, rejects, suspends, or reinstates | N-EMP-06 |
| Expiry warning | 30 days before a MOA or accreditation end | N-EMP-07 |

## 4. Reports and exports

| Report | Filters | Export |
| --- | --- | --- |
| Company engagement | Term, program, accreditation, MOA end | CSV |

The employer sees the own company only.

## 5. Audit entries

| Action | Row |
| --- | --- |
| Company create or edit | Actor, role, action, target, outcome |
| Membership request | Actor, role, action, target company, outcome |
| Document upload | Actor, role, action, target, kind, file, outcome |
| Case open or submit | Actor, role, action, target, program, term, outcome |
| Posting create, publish, close, reopen | Actor, role, action, target, reason, outcome |
| Application review | Actor, role, action, target, old state, new state, reason |
| Interview record | Actor, role, action, target, date, mode, outcome |
| Offer send or withdraw | Actor, role, action, target, deadline, reason, outcome |
| Time entry decision | Actor, role, action, target, decision, reason, outcome |
| Report comment | Actor, role, action, target, week, outcome |
| Evaluation submit | Actor, role, action, target, score count, outcome |
| Completion confirm | Actor, role, action, target, outcome |
| Sensitive read | Actor, role, action, target, time, outcome |
| Denied action | Actor, role, action, target, reason, outcome |

## 6. Data touched

| Data item | Read | Write |
| --- | --- | --- |
| Company | Own | Create, edit before the accreditation |
| Membership | Own | Create a request |
| Company document, MOA | Own | Upload |
| Verification case | Own | Create, edit after a reopen |
| Accreditation | Own | No |
| Posting | Own | Create, edit, publish, close, reopen |
| Application | Own postings | Review |
| Interview | Own | Create |
| Offer | Own | Create, withdraw |
| Placement | Own company | No |
| Time entry | Own placement | Decide |
| Weekly report | Own placement | Comment |
| Evaluation | Own placement | Create |
| Completion | Own placement | Confirm |
| Student | Name, program, year level | No |
| Report | Own company | No |
