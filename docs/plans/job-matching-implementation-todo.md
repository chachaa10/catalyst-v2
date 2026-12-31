# Job matching implementation todo

Status: Option A complete. Option B complete.
Last updated: 2027-01-01.

Scope: rule-based matching plus Postgres full-text and trigram search. This plan excludes embeddings, learned ranking and LLM assistance.

## Baseline completed

- [x] A-1. Seed the active skill catalog with 1,175 practical skills.
- [x] A-2. Map all 13 programs to program job skills and shared general work skills.
- [x] A-3. Score postings with listed skills, program job skills and general work skills.
- [x] A-4. Keep the documented 40% program, 40% skills and 20% location weights.
- [x] A-5. Keep required and preferred skills separate. Matching never disqualifies a student.
- [x] A-6. Explain listed skill matches, program job skill matches, other posting skills and preferred locations. Do not show numerical scores.
- [x] A-7. Show program and general job skills first in student onboarding, student profile and company posting drafts.
- [x] A-8. Add unit tests for program mappings and rule-based matching.
- [x] A-9. Confirm every mapped skill slug exists in the seeded skill catalog.

## Option A: complete rule-based matching

Goal: finish explainable rule scoring with no new infrastructure.

- [x] A-10. Define typed match reason codes and metadata in the internships domain. Keep display text at the presentation layer.
- [x] A-11. Add tests for every reason type, tie-break order, missing program, missing skills, missing location and all-program postings.
- [x] A-12. Define behaviour for archived or unknown skill slugs and unknown program slugs. Never give credit for archived catalog skills.
- [x] A-13. Add missing-skill guidance for students. Separate required and preferred gaps. Prioritise skills from the student's program and general work skills.
- [x] A-14. Show missing-skill guidance on posting detail or application review without blocking an application.
- [x] A-15. Make the 40/40/20 weights configurable through validated system settings. Keep the documented defaults when settings are absent or invalid.
- [x] A-16. Add the matching weight settings to the canonical seed inventory and governance audit trail.
- [x] A-17. Audit every screen that displays matching results. Confirm plain reasons are visible and numerical scores stay hidden.
- [x] A-18. Add component tests for match reasons and missing-skill guidance.
- [x] A-19. Add integration tests with realistic student profiles across all 13 programs.
- [x] A-20. Add a deterministic ranking test for equal scores, deadlines and posting slugs.
- [x] A-21. Measure discovery load and scoring time with a seeded volume of postings. Record the baseline before Option B.
- [x] A-22. Document the final scoring formula, reason codes and fallback rules in this plan or the student portal plan.

## Option A implementation notes

### Scoring formula

Eligibility stays separate from matching. Matching never disqualifies a student.

`score = programWeight * programMatch + skillWeight * skillScore + locationWeight * locationMatch`

- `programMatch` is 1 when the student program matches a posting program or the posting accepts all programs. A missing program gives 0.
- `skillScore` uses active listed student skills and the student program job skills. General work skills are part of the program job skills.
- Required ratio is matched active required skills divided by all active required skills.
- Preferred ratio is matched active preferred skills divided by all active preferred skills.
- When both groups exist, `skillScore = requiredRatio * 0.7 + preferredRatio * 0.3`.
- When only one group exists, `skillScore` is that group ratio. When neither exists, it is 0.
- `locationMatch` is 1 when a preferred location matches an accepting branch address or the posting location. A missing preferred location gives 0.

### Weights and settings

- Setting keys are `matching.weight_program`, `matching.weight_skills` and `matching.weight_location`.
- Seeded defaults are 0.4, 0.4 and 0.2. They mean 40 percent program, 40 percent skills and 20 percent location.
- Each weight must be a finite number from 0 to 1. The sum must be 1 within 0.0001.
- Any missing, non-numeric, negative, out-of-range or non-normalized value falls back to all documented defaults.
- `packages/db/prisma/seed-parts/seed-governance.ts` owns the canonical keys. Development and production mini-seed both use it and record `updatedById`.

### Reason codes and metadata

- `all_programs`: no metadata.
- `program_match`: `program` abbreviation.
- `matched_skills`: `skills` names.
- `program_job_skills`: `program` abbreviation and `skills` names.
- `other_skills`: `skills` names.
- `preferred_location`: `location` text.

The domain returns codes and metadata only. The web presentation layer maps each code to plain text and never renders the numeric score. Posting detail shows reasons and missing-skill guidance. Other discovery screens do not show scores.

### Missing-skill guidance

- Guidance uses posting required and preferred skills that are not listed in the student profile.
- Program job skills and general work skills sort first inside each gap group.
- Posting detail shows required and preferred gaps in separate groups.
- The guidance says it does not block an application. Posting detail keeps the Apply action when the student is eligible.

### Archived and unknown slugs

- Archived catalog skills carry `archived: true` from the repository and give no score, reason or guidance credit.
- The profile query already excludes archived skills.
- An unknown skill slug matches only by exact trimmed lower-case slug when both profile and posting list it.
- An unknown program slug matches posting programs by exact slug and falls back to general work skills.
- A missing program gives no program credit and no program job skills.

### Ranking ties

- Recommended tab ranks eligible postings first.
- Match sort uses score descending, deadline ascending and slug ascending.
- Complete ties keep the input order.
- Closing sort uses deadline ascending. Newest and slots sorts keep their existing deadline tie-break.

### Measurement baseline

Run `bun scripts/measure-discovery.ts`.

Baseline on 2027-01-01 with 1,000 seeded postings and 13 realistic profiles over 15 measured runs on Linux x64 Node v26.12.1:

- Average full cycle for all 13 profiles: 440.63 ms.
- Median full cycle: 420.81 ms.
- Best and worst runs: 359.92 ms and 566.71 ms.
- Average per profile: 33.89 ms.
- Average per posting score: 0.0339 ms.

## Option B: add Postgres full-text and trigram search

Goal: replace in-memory keyword substring filtering with Postgres search while Option A controls eligibility and ranking.

- [x] B-1. Confirm that the target Neon Postgres plan supports required extensions and features. Check `pg_trgm`, `unaccent`, full-text indexes and expression indexes on a disposable database. Local PostgreSQL 18 verified `pg_trgm`, `unaccent`, GIN full-text indexes and GIN trigram indexes. The target Neon free plan runs PostgreSQL 18.7. The empty production database was reset with user approval and migrated to the Prisma 8 baseline. Production now has `pg_trgm` and `unaccent`, the search tables, indexes and triggers, and a repeat migration replay passed.
- [x] B-2. Define the searchable posting document: title, description, responsibilities, qualifications, company name and active skill names.
- [x] B-3. Choose field weights for full-text search. Give title and skills higher weight than long descriptions.
- [x] B-4. Add a migration or hand SQL for the search vector and indexes. Include a maintained `tsvector` column or expression index plus GIN indexes for full-text and trigram search.
- [x] B-5. Verify migration replay, rollback, schema contract output and database invariant checks. Hand SQL replayed twice on a fresh disposable database, trigger invariants were checked, and the generated contract stayed unchanged. Rollback follows the ADR 0001 snapshot or forward-fix policy because Prisma has no automatic down migration.
- [x] B-6. Define skill aliases and common synonyms. Decide whether aliases are seeded reference data or Admin-managed records. Decision: seeded reference data only for release one.
- [x] B-7. Add alias data and tests for program terms, abbreviations and common wording differences such as customer support and customer service.
- [x] B-8. Add a repository method that returns posting IDs matching a keyword through Postgres full-text and trigram search. Use parameterised SQL only.
- [x] B-9. Normalize query input: trim, collapse whitespace, handle short tokens, quoted phrases and punctuation. Keep the existing 160-character limit.
- [x] B-10. Combine full-text and trigram results without duplicates. Define one deterministic relevance order for equal matches.
- [x] B-11. Feed the searched posting IDs into the existing rule scorer. Eligibility and ranking stay in the domain layer.
- [x] B-12. Keep Option A ranking as the final sort. Postgres search narrows candidates. It does not replace skill scoring.
- [x] B-13. Wire search into discovery only when the keyword is non-empty. Empty keyword keeps the current listing path.
- [x] B-14. Use the same search path for saved-search reruns. Stored criteria stay live and no posting results are stored.
- [x] B-15. Keep facets, result counts and pagination consistent with search results. Remove duplicate counts caused by joined skill rows.
- [x] B-16. Add integration tests for exact terms, phrases, typos, hyphenated skills, abbreviations, synonyms and zero-result queries.
- [x] B-17. Add regression tests that compare Option B results with the current keyword filter for simple queries.
- [x] B-18. Run `EXPLAIN ANALYZE` on representative queries. Confirm indexes are used and set an acceptable latency target.
- [x] B-19. Add a safe fallback or rollout switch. If Postgres search fails, log the failure and use the existing keyword filter until fixed.
- [x] B-20. Measure query latency, zero-result rate and search failures after release. The production instance was measured in a rolled-back transaction with 3,000 synthetic postings and 12 representative queries. Live telemetry uses the existing search metadata and structured fallback logging after deployment.
- [x] B-21. Update the discovery docs and search query tests when Option B replaces the in-memory keyword filter.

## Option B implementation notes

### Searchable document and weights

Hand SQL in `packages/db/prisma/hand-sql.sql` adds `pg_trgm`, `unaccent`, `posting_search_documents`, `posting_search_tokens` and `skill_search_aliases`.

The maintained search document stores normalized title, company, active skill and body fields. Active skill names exclude archived skills. Body text combines description, responsibilities and qualifications.

The full-text vector uses `simple` configuration and these weights:

- Title: A.
- Active skill names: A.
- Company registered name: B.
- Description, responsibilities and qualifications: C.

Triggers refresh the document and token rows when a posting changes, a company registered name changes, a posting skill changes, or a skill name or archived state changes. The token table stores normalized tokens from all fields and has a GIN trigram index.

Indexes:

- `posting_search_documents_vector_gin` for full-text search.
- `posting_search_documents_document_trgm` and `posting_search_documents_title_trgm` for trigram search.
- `posting_search_tokens_token_trgm` for token-level typo search.

### Query normalization and aliases

`packages/core/src/modules/internships/domain/discovery-search.ts` normalizes queries. It strips accents and punctuation, lowercases, trims and collapses whitespace. It parses quoted phrases, handles short tokens without errors and builds a parenthesized `to_tsquery` from alphanumeric tokens only.

Aliases are static reference data in `discoverySearchAliases` and are seeded into `skill_search_aliases` by `seedSkillAliases` in `packages/db/prisma/seed-parts/seed-reference.ts`. Seed validation checks every alias skill slug exists in the seeded skill catalog. Development and production seeds run the alias seed after skills.

Examples: customer support and customer care map to customer service. QA maps to quality assurance. HR maps to human resources. BSBA maps to business administration and business management. Program abbreviations and OJT wording are included.

### Ranking, fallback and metadata

`searchDiscoveryPostingIds` runs parameterised Prisma 8 raw SQL. It combines full-text matches and token trigram matches without duplicates. Deterministic SQL order is full-text rank descending, trigram similarity descending and posting ID ascending.

The application feeds matching posting IDs into the existing Option A scorer and keeps Option A scoring, eligibility and final ranking. Empty or punctuation-only keywords use the existing listing path. Saved-search reruns use the same `discoverPostings` path.

On a Postgres search error the repository logs a warning and returns a fallback outcome. Discovery then uses the old in-memory keyword filter. `DiscoveryResult.search` exposes `mode`, `durationMs` and `candidateCount` for tests and future telemetry.

### Latency target and measurements

Accepted target: selective keyword searches should finish under 100 ms and common keyword searches under 500 ms for 30,000 postings on the reference local PostgreSQL 18 environment.

Measured on 2027-01-01 with 30,000 generated postings on local PostgreSQL 18 via `EXPLAIN (ANALYZE, BUFFERS)`:

- Selective zero-match query: 17.6 ms with bitmap index scans on `posting_search_documents_vector_gin` and `posting_search_tokens_token_trgm`.
- Common exact phrase query returning 6,000 matches: 283 ms using the full-text GIN index, token trigram index and anti-join deduplication.
- Common typo query returning 6,000 matches: 416 ms using token trigram intersection and full-text index for the exact token.

These synthetic postings share repeated text. Real posting diversity should reduce candidate counts.

### Production-instance measurement

Run on 2027-01-01 against the target Neon free-plan production instance on PostgreSQL 18.7. The test opened one transaction, inserted synthetic benchmark data, measured the search query and rolled everything back. Post-rollback counts for users, institutions, programs, skills, postings, search documents and search tokens were zero.

- 3,000 synthetic postings, 280 skills, 12 queries and 5 measured runs per query after 2 warmups.
- Average query latency: 165.64 ms.
- Worst query average: 294.31 ms.
- Fastest query average: 92.38 ms.
- Zero-result rate: 16.7 percent. Two of 12 queries returned no candidates. One was the intentional no-match probe. One queried a skill absent from the synthetic sample.
- Search failures: 0.

Live post-release telemetry uses `DiscoveryResult.search` metadata and the structured fallback warning log after deployment.

### Incomplete items

No Option B implementation items remain open. Live production telemetry starts after deployment.

## Verification gate

- [x] Run `bun run check`.
- [x] Run unit, integration and relevant browser tests for discovery and posting drafts. Full unit suite, relevant integration tests, the posting detail component test and `posting-takedown.e2e.spec.ts` (3 tests) pass.
- [x] Confirm matching never changes eligibility or application rights.
- [x] Confirm AI feature flags remain disabled.
- [x] Confirm no new personal data is collected for matching.
- [x] Confirm every displayed match reason is plain language and contains no score.

## Order

1. Complete A-10 to A-22.
2. Start B-1 to B-5 while A evaluation fixtures run.
3. Add aliases and searchable documents in B-6 to B-10.
4. Integrate search in B-11 to B-17.
5. Measure, roll out and document in B-18 to B-21.

## Open decisions

- [x] Matching weights are configurable through validated system settings with 40/40/20 defaults.
- [x] Skill aliases are seeded reference data only for release one.
- [x] Search quality target is under 100 ms for selective queries and under 500 ms for common queries at 30,000 postings on the reference local environment.
- [x] Fallback behaviour logs the search failure and uses the existing in-memory keyword filter.
