# Reporting and Exports

Scope: shared (Part A9)
Last updated: 2026-11-18
Status: Earlier design for reference

The report tables below describe an earlier release plan. Use the [current role workflows](../../README.md#2-first-release-guidance) and [permissions matrix](permissions-matrix.md). Admin OJT exports show totals only. The first release has no accreditation report.

## 1. Report list

| ID | Report | Main question | Access |
| --- | --- | --- | --- |
| R-01 | Student progress | How many hours remain for each student? | Admin, Student (own row) |
| R-02 | Company engagement | How many students does each company host? | Admin, Employer (own company) |
| R-03 | Adviser workload | Which adviser holds the oldest queue? | Admin, Adviser (own rows) |
| R-04 | Accreditation and compliance | Which company holds a valid accreditation? | Admin, Auditor (assigned cases) |
| R-05 | Admin global | What is the state of the term? | Admin |

## 2. Common filter rules

- The term filter holds the active term by default. A closed term can be chosen.
- The program, company, adviser, section course, status, and date range filters are optional.
- The filter applies to the table and the export.
- A filter change reloads the report and stays in the URL.
- The row count and the last update time show above the table.
- A filter with no row shows the empty state and a "Clear filter" action.

## 3. Report detail

### 3.1 R-01 Student progress

Columns: student ID, name, program, section course, company, start date, end date, approved hours, course hours, remaining hours, evaluation summary, completion status.

Filters: term, program, section course, company, completion status.

Sort: name, remaining hours, completion status.

The student sees the own row only. The evaluation summary shows "Pending" until both evaluations submit (BR-103).

### 3.2 R-02 Company engagement

Columns: company, accreditation status, MOA end date, active postings, applications, offers, placements, completed students.

Filters: term, program, accreditation status, MOA end date.

Sort: company name, placements.

The employer sees the own company only.

### 3.3 R-03 Adviser workload

Columns: adviser, section course, students, pending reports, oldest pending report, pending evaluations, completed placements.

Filters: term, adviser, section course.

Sort: oldest pending report, pending reports.

The adviser sees the own section courses only.

### 3.4 R-04 Accreditation and compliance

Columns: company, program, term, case status, assigned auditor, MOA end date, accreditation end date, posting count.

Filters: term, program, case status, auditor, end date.

Sort: accreditation end date, case status.

The auditor sees the assigned cases only.

### 3.5 R-05 Admin global

Content: counts by program, term, company status, and placement status. A completion rate and the open overrides.

Filters: term, program.

The report holds summary cards and small tables. It holds no row list.

## 4. Export and print

- Each report exports to CSV (a comma-separated text file) with the current filter.
- The file name is `{report}-{yyyy-mm-dd}.csv`.
- The stream sends the header, then the rows.
- The cap is 50,000 rows. Above the cap, the screen says "The export is large. We will email a link."
- The background job writes the file and sends a notice.
- The CSV holds the visible columns only.
- The student ID is a quoted text field.
- A date uses the ISO 8601 form. A minute value is an integer.
- The browser print works on the table. No print layout in the first release.

## 5. Access and scope

- A report read needs `report: read`. An export needs `report: export`.
- The row scope follows the record scope (A4).
- A student reads the own row only.
- An employer reads the own company only.
- An auditor reads the assigned cases only.
- An adviser reads the own section courses only.
- A report with no row shows the empty state.

## 6. Freshness

- The read model updates within 1 minute of a change.
- The hub shows the last update time for each report.
- The screen reads a 60-second cache keyed by the filter.
- The export reads the current data, not the cache.

## 7. Open questions and risks

- Risk: A large export can time out. The row cap and the background job handle it.
- Risk: A spreadsheet can drop the leading zeros of a student ID. The export quotes the field. The school must open the file as text.
- Risk: The student progress report holds the evaluation summary. The student sees the own scores after both submit.
- Risk: The employer report changes rows after a membership switch.
