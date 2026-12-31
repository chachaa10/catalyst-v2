---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Business rules

## Enrollment and academic configuration

- Require a valid section for individual and bulk enrollment. Preview and confirm missing section creation when a value is supplied. Reject blank sections. Resolve incomplete old records through Admin. A missing Adviser still permits recruitment, acceptance and initial uploads. Block deployment until assigned.
- Validate CSV and XLSX imports as a whole. Match returning students by ID and verify identity. Reject duplicates or conflicts before committing accounts, sections and enrollments together. Failed email delivery never rolls back a successful import.
- Keep one active term. Prepare Upcoming terms, transition automatically with manual override and preserve locked cohorts. Copy settings and section structures with preview. Do not copy people, assignments or internship records.
- Admin sets required hours. The program Adviser can justify a pre-lock program-wide override and configures PEF eligibility and the applicable ceiling. Require positive values with PEF threshold ≤ required hours ≤ credit ceiling where a ceiling applies. Reject inconsistent combinations before locking. Freeze all three together before semester start, including for late entrants. Do not alter a locked cohort through a term override, copy, reassignment or later enrollment.
- Block Graduated status during individual or bulk processing if required OJT remains incomplete. Semester closure alone never starts the six-month account timer.

## Recruitment and placement

Verification authorizes eligible recruitment without per-post moderation. Use fixed branch targets, count only confirmed acceptances and honor valid offers above target. Interviews and pending offers reserve nothing. Apply the earliest active seven-day grace cutoff under the [recruitment rules](../plans/recruitment-lifecycle.md). Ordinary intake closure preserves existing applications. Verification restrictions, takedowns and vacancies have separate effects. Never expose competing outcomes beyond generic unavailability.

## Recruitment matching

Matching ranks postings but never changes eligibility or application rights. The score is `programWeight * programMatch + skillWeight * skillScore + locationWeight * locationMatch`. The seeded weights are 0.4 program, 0.4 skills and 0.2 location. Validated system settings can change them. Missing or invalid settings fall back to all defaults together.

- `programMatch` is 1 when the student program matches a posting program or the posting accepts all programs. A missing program gives 0.
- `skillScore` uses active listed student skills and the program job skills. When required and preferred groups both exist, it is 0.7 times the required match ratio plus 0.3 times the preferred match ratio. A single group uses its own ratio. No groups gives 0. Archived catalog skills give no credit.
- `locationMatch` is 1 when a preferred location matches an accepting branch address or the posting location. A missing preference gives 0.

The domain returns reason codes and metadata only. Presentation maps them to plain language and never renders a numeric score. Reason codes are `all_programs`, `program_match`, `matched_skills`, `program_job_skills`, `other_skills` and `preferred_location`. Missing-skill guidance separates required and preferred gaps, prioritises program job skills and general work skills, and does not block an application. Recommended results rank eligible postings first, then score descending, deadline ascending and slug ascending.

Keyword search uses Postgres full-text and trigram indexes with seeded skill aliases. Search ranks candidates by full-text rank, trigram similarity and posting ID, then passes them to the domain scorer. Empty keywords use the normal listing path. Saved-search reruns use the same path. A search failure logs a warning and falls back to the normalized keyword filter.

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
