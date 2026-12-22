# Business rules

## Enrollment and academic configuration

- Require a valid section for individual and bulk enrollment. Preview and confirm missing section creation when a value is supplied. Reject blank sections. Resolve incomplete old records through Admin. A missing Adviser still permits recruitment, acceptance and initial uploads. Block deployment until assigned.
- Validate CSV and XLSX imports as a whole. Match returning students by ID and verify identity. Reject duplicates or conflicts before committing accounts, sections and enrollments together. Failed email delivery never rolls back a successful import.
- Keep one active term. Prepare Upcoming terms, transition automatically with manual override and preserve locked cohorts. Copy settings and section structures with preview. Do not copy people, assignments or internship records.
- Admin sets required hours. The program Adviser can justify a pre-lock program-wide override and configures PEF eligibility and the applicable ceiling. Require positive values with PEF threshold ≤ required hours ≤ credit ceiling where a ceiling applies. Reject inconsistent combinations before locking. Freeze all three together before semester start, including for late entrants. Do not alter a locked cohort through a term override, copy, reassignment or later enrollment.
- Block Graduated status during individual or bulk processing if required OJT remains incomplete. Semester closure alone never starts the six-month account timer.

## Recruitment and placement

Verification authorizes eligible recruitment without per-post moderation. Use fixed branch targets, count only confirmed acceptances and honor valid offers above target. Interviews and pending offers reserve nothing. Apply the earliest active seven-day grace cutoff under the [recruitment rules](../plans/recruitment-lifecycle.md). Ordinary intake closure preserves existing applications. Verification restrictions, takedowns and vacancies have separate effects. Never expose competing outcomes beyond generic unavailability.

## BSIS IS 181

Use fourth year, first semester, six units, 430 official hours for PEF, 486 required and 500 maximum credit. Preserve actual minutes. Count Sunday through Saturday. Apply eight regular net hours per day across shifts, hold excess until covered by Adviser-approved signed overtime authorization, and enforce the [weekly rest rules](../plans/bsis-ojt-cross-role-draft.md). An overtime hold alone does not withhold eligible regular time.

Release verified eligible minutes once after all initial checks. Count any authorized carry-over once. Official credit is limited by the applicable ceiling. Remaining hours cannot fall below zero. Physical certificate hours and Ledger entries do not increase credit.

Before completion, a corrected WAR recalculates credit while preserving previously unlocked steps, signatures, submitted files and evaluation results. For example, a change from 435 to 425 keeps the PEF available. A change from 490 to 480 keeps submitted final evidence but blocks completion until the shortfall is resolved. Avoid duplicate unlock alerts. Completed records stay read-only.

## Admin dashboard

Default to the active term. Count distinct students per metric under the original OJT enrollment, including later completions. Never add the four overlapping counts together. No student drill-down from internship metrics.

| Metric | Qualifying fact |
| --- | --- |
| Enrolled | Enrolled in the selected OJT cohort |
| With Placement | Confirmed internal or external placement, including subsequent stages |
| Deployed | Verified Week 1 with official start established |
| Completed | Explicit Adviser completion decision |

An applicant with several applications and no confirmation contributes zero to With Placement. A continuing external student completing next term contributes once to Completed in the original cohort.
