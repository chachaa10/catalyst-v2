# Internship Matching Design

Scope: shared (the student and the admin)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file designs the student match. It holds the decision, the data, the score, the surfaces, the API, and the rollout.
The glossary holds the terms. The design decisions hold SYS-DD-019 and SYS-DD-020.
The UI/UX update is a follow-up.

## 2. The request and the scope

The panelist asks for job matching. The student must find an internship with less search.
The volume is 5-10k students and about 1k postings. One Postgres database holds the data.

The first release ranks the eligible postings for the student. It does not assign a placement.
The employer ranking waits for phase 2. The allocation is out of scope.

## 3. The decisions

SYS-DD-019 sets discovery, not allocation.
SYS-DD-020 sets a fixed weighted score, not a learned model.
The score computes on read. The student sees a label and the reasons. The admin sees the raw score.

## 4. The data model

### 4.1 The new records

| ID | Record | Main fields |
| --- | --- | --- |
| DM-036 | Skill | id, name, category, state |
| DM-037 | Student skill | id, student, skill, added at |
| DM-038 | Posting skill | id, posting, skill |
| DM-039 | Match feedback | id, student, posting, kind, reason, at |
| DM-040 | Match setting | id, weights, bands, enabled, updated at, updated by |

### 4.2 The profile fields

The student record adds the city and the work mode preference.
The work mode preference is onsite, remote, hybrid, or any.
The student picks up to 10 skills. The posting holds up to 10 skills.

### 4.3 The keys

- One skill name for each skill.
- One student skill for each student and skill.
- One posting skill for each posting and skill.
- One active match setting.
- The index on the posting holds the program, the state, and the deadline.

## 5. The score

### 5.1 The eligible set

The eligible posting matches the student program, is published, holds a free slot, and has a deadline today or later.
The program is a hard filter. The score runs after the filter.

### 5.2 The five factors

Each factor is 0 to 1.

| Factor | Weight | Value |
| --- | --- | --- |
| Skill fit | 50 | The matched skills divided by the posting skills. |
| Location fit | 15 | 1 for the same city. 1 for a remote posting. 0 for another city. |
| Work mode fit | 10 | 1 for the same mode or "any". 0 for a different mode. |
| Date fit | 15 | 1 for a start inside the term. 0.5 for a start within 14 days before the term. 0 otherwise. |
| Freshness | 10 | 1 minus the age in days divided by 30, at least 0. |

The score is the weighted sum, 0 to 100.
The weights renormalize over the factors with data. A posting with no skills keeps the other four factors.

### 5.3 The bands

| Band | Score | Label |
| --- | --- | --- |
| Strong | 80-100 | "Strong match" |
| Good | 60-79 | "Good match" |
| Possible | 0-59 | "Possible match" |

### 5.4 The reasons

The panel shows the top 2 factors and the largest gap.
The strength text:

- "5 of 7 skills match."
- "The company is in your city."
- "The work mode matches your preference."
- "The start date fits your term."
- "The posting is new."

The gap text:

- "2 skills to add: SQL, Excel."
- "The company is in another city."
- "The work mode differs from your preference."
- "The start date is outside your term."

The tone stays neutral. The gap names one fact. The panel does not promise a slot.

### 5.5 The cold start

A student with no skills sees the "Add your skills" prompt on the Home.
The score falls back to the location, the work mode, and the dates.
The label stays "Possible match" until the student adds 3 skills.

## 6. The surfaces

| Surface | Change |
| --- | --- |
| Home | A "Recommended for you" section with 3 cards. A "See all matches" link. |
| Postings | A sort control with "Newest" (default) and "Best match". A label on each card. A "Show all" toggle. |
| Posting detail | A "Why this match" panel with the label, 2 strengths, and 1 gap. A "Not for me" action. |
| Student profile | A "Skills" section with up to 10 skills. A "City" field. A "Work mode" preference. |
| Posting form | A "Skills" section with up to 10 skills. |
| Admin matching | The skill list, the weights, the bands, and the on/off switch. |
| Admin dashboard | The score distribution, the view, apply, and dismiss counts, the compute time, and the cache hit rate. |

The label holds a word and an icon. The label is not color alone.
The panel is keyboard reachable. The reasons are text.

## 7. The rules

- The student holds at most 5 active applications. The active states are submitted, under review, shortlisted, interview, and offered. A rejection, a withdrawal, or an expiry frees a slot.
- The student sees all eligible postings. The "Show all" toggle removes the rank and shows the newest first.
- The employer sees the student skills only after the student applies. The employer does not see the score.
- Each admin change writes an audit row.

## 8. The API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/student/postings?sort=match` | The eligible postings with the label, the reasons, and the gap. |
| GET | `/api/v1/student/skills` | The own skills. |
| PUT | `/api/v1/student/skills` | Replace the own skills. |
| PUT | `/api/v1/student/profile` | The city and the work mode. |
| POST | `/api/v1/student/postings/:id/feedback` | The "Not for me" reason. |
| GET | `/api/v1/admin/matching` | The settings. |
| PUT | `/api/v1/admin/matching` | The weights, the bands, and the switch. |
| GET | `/api/v1/admin/matching/stats` | The counts and the timings. |

The student response holds the label, the reasons, and the gap. It does not hold the raw score.
The admin response holds the raw score.

## 9. The rollout

- Step 1: the skill list, the student skills, the posting skills, the city, and the work mode.
- Step 2: the score, the label, the reasons, the Home section, the sort, and the panel.
- Step 3: the "Not for me" feedback, the admin dashboard, and the audit row.
- Phase 2: the employer applicant ranking.

## 10. The acceptance criteria

- The score is deterministic for the same data and the same settings.
- The reasons match the score factors.
- The eligible filter is exact.
- The cold start works.
- The admin can edit the weights and the bands.
- Each admin change writes an audit row.
- The score computes in under 200 ms for 1k postings.
- The label is not color alone.

## 11. The failure modes

| Case | Fallback |
| --- | --- |
| The skill list is empty. | The date sort. |
| The posting has no skills. | The score uses the other four factors. |
| The student has no skills. | The prompt and the four-factor score. |
| The weights are wrong. | The admin tunes the weights. The dashboard shows the counts. |
| The employer adds all skills. | The posting skills cap at 10. The admin reviews the list. |
| The cache is stale. | The cache expires in 5 minutes. |
| The filter hides a posting. | The "Show all" toggle. |
| The label is wrong. | The reasons name the factors. The admin sees the raw score. |

## 12. The open items

- The skill list content. The school names the 50 skills.
- The student city and the work mode are new profile fields. The UI/UX update is a follow-up.
- The weights are a starting point. The admin tunes them after the first term.
- The employer ranking is phase 2.
- The allocation is out of scope.
