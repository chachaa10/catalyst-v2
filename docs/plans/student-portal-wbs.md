# Student portal work breakdown structure

[Approved product decisions](student-portal.md) · [First desktop design](#first-desktop-design) · [Assignments](#work-packages) · [Release checks](#release-checks)

The main thread owns product decisions, screen design, dependencies, dispatch and acceptance. Only Pi workers implement or change code, fixtures, tests and migrations. They do not invent layouts, wording, interactions or business rules. A worker reports a missing decision to the main thread and continues independent work. Do not launch nested workers.

## Original prototype baseline

The first milestone is a reviewable desktop journey using synthetic data. At the prototype baseline, Home showed a placement summary. See [current gaps](student-portal-open-gaps.md) for later integration evidence. The approved inventory covers 39 student routes, including 14 sidebar destinations. A route in the inventory does not imply a working screen.

| Package | Pi assignment | State | Evidence or exit condition |
| --- | --- | --- | --- |
| 0.1 | planclose | Verified | All 13 rounds approved, links intact and policy caveats retained |
| 0.2 | fixtures | Verified | [Eight synthetic student states](student-prototype/scenarios.json) |
| 0.3 | fixturecheck | Verified | [Independent fixture checks](student-prototype/verify.mjs) pass against 0.2 |
| 0.4 | Main thread | Designed | Home hierarchy and state rules below |
| 0.5–0.8 | Pi prototype implementation | Desktop prototype ready for review | [Live prototype](http://127.0.0.1:5186/design-system?student=1#active/home). Main checked all eight Home states and 17 views at 1440 px, both confirmation paths, a corrected sample SCR, time entry through the weekly report and completed records. Simulated data only. |
| 0.9 | Pi integration and browser evidence | Desktop review in progress, mobile pending | Desktop review underway against the 0.5–0.8 evidence; mobile review not yet started |

## First desktop design

The student should immediately see what they can do, who is acting next and whether they may start work. Use one shell and change the content with the placement state. The main thread reviews the live development catalog before releasing any screen brief for implementation.

- At 1440 px use a 248 px persistent sidebar, a 64 px header and a centered content area up to 1120 px wide. Allow 32 px on each side and 24 px between regions. Keep the approved sidebar order. Place the account menu at the foot. Put breadcrumbs on the left of the header and Inbox and Notifications on the right.
- Start with “Good morning, Mika” and one plain stage label. Follow with the next decision. Below it use a two-to-one column split for work and deadlines. Put recent activity and announcements below. Preserve the same reading and keyboard order. Hide irrelevant sections.
- Use the existing Catalyst theme, IBM Plex Sans, IBM Plex Mono for hours and identifiers, Hugeicons and existing shadcn-svelte parts. Use one primary button per decision. Distinguish approval, pending and blocked states with text and icons. Avoid decorative charts.
- In the review build only, put the scenario selector outside the student shell. Use synthetic facts only. Never let a query parameter select a real student, role or permission.
- At 390 px put navigation in a drawer and stack the regions. Show the next action before secondary facts. At 320 px keep long company names readable and actions reachable. No horizontal page scrolling.

| Fixture | First decision and exact action | Supporting information and boundary |
| --- | --- | --- |
| new | Two equal paths, “Explore internships” and “Register external internship” | Show readiness beneath the choices. No fabricated placement or hours. |
| offer | “Review offer” | Show company, position and a real deadline if available. Never accept directly from Home. |
| external | “View registration” | Company verification is complete. Adviser review is pending. Do not imply approval. |
| returned | “Correct SCR” | Show the missing guardian signature inline. Keep unaffected folder approvals and institutional MOA coverage intact. Open the SCR detail in Requirements. |
| cleared | “View placement” | Use 6 January 2027 as the example date. Show the 11 January start and keep attendance locked. |
| active | “Add time record” | Show 240 of 480 hours, 24 pending and 240 remaining. Today’s work links to attendance, journal and weekly report. |
| hold | “View hold details” | Keep prior credit visible. Block attendance during the hold and limit sensitive details. |
| completed | “View OJT records” | Show 480 approved hours and the adviser decision. Keep the certificate distinct from the school record summary. |

A failed placement read replaces dependent actions with “Try again”. An empty result shows both starting paths. A permission denial exposes no record facts. The current Home loader does not supply all eight states. Production reads require the owning services to supply clearance, official start and semester end reference, application, review and hours facts explicitly.

## Work packages

Each ID has one writer at a time. IDs separated by commas in the dependency column must all be accepted first. A group of IDs in the same phase can run together only where dependencies and files permit. Main-thread design approval precedes every UI assignment, including reviewer screens. Additional screen designs stay with the main thread.

| ID | Deliverable and Pi write scope | Depends on | Acceptance evidence |
| --- | --- | --- | --- |
| 0.5 | Prototype shell, route registry and isolated scenario switcher | 0.1–0.4, catalog review | Render all eight states with no production writes or live personal data |
| 0.6 | Recruitment prototype screens under discovery, applications and external | 0.5 | Both pathways reach confirmation and disclose affected records |
| 0.7 | Deployment and work prototype screens under requirements, time and weekly reports | 0.5 | Correct one returned file, observe future clearance and prepare a weekly report |
| 0.8 | Home, completion and records prototype screens | 0.5 | Eight-state review and completed record drill-down |
| 0.9 | Prototype integration and browser evidence | 0.6–0.8 | Main thread reviews desktop first, then mobile. Resolve review findings before production integration. |
| 1.1 | Record the approved transport decision in an ADR. Define shared contracts and migration order. | 0.9 | Named server actions and loads documented. Public facades and ownership agreed. |
| 1.2 | Identity, onboarding, editable profile, policy pair and corrections | 1.1 | Stale acceptance fails. Admin correction affects only dependent actions. |
| 1.3 | Private files, reusable versions, upload and download checks | 1.1 | Replacing a résumé preserves a submitted copy. Cross-account access fails. |
| 1.4 | Scoped Inbox, notices, announcements and durable email delivery | 1.1 | Reassignment revokes access. Retried sends do not duplicate messages. |
| 1.5 | Production shell, Home, profile, settings, support and header integration | 1.2–1.4 | Role and ownership checks, recovery, restricted states, no dead links |
| 2.1 | Discovery, company profiles, matching, bookmarks and saved searches | 1.5 | Branch intake during seven-day grace, target slots, allowance labels and transparent matching |
| 2.2 | Application drafts, interview actions, Company Representative decisions and offers | 2.1 | One ongoing attempt across locations, optional RSVP, explicit branch consent and independent offer expiry |
| 2.3 | Shared confirmation transaction and placement snapshots | 1.5 | One placement, no slot reservations, private competitor closures, audit and outbox |
| 3.1 | External draft, company proposal, duplicate review and evidence | 1.5 | Incomplete drafts persist. Existing verification can be reused. |
| 3.2 | Company Auditor verification, adviser review and revisions | 3.1 | Stale approvals fail. Reviews alone create no placement. |
| 3.3 | Join internal and external confirmation paths | 2.2, 2.3, 3.2 | Race both confirmations. One placement wins and neither path grants deployment. If external confirmation wins, verify that a later company claim exposes no placement or documents to the representative. |
| 4.1 | Scoped requirements, templates, revisions and adviser decisions | 3.3 | Retain approved files and assigned templates. Test late submissions and waivers. |
| 4.2 | Coverage at start | 1.5 | Preserve active students after expiry. Require current coverage for new starts. |
| 4.3 | Clearance, holds, changes, overrides and official date rules | 4.1, 4.2 | Require notarized MOA coverage for recording and initial clearance for credit. Revise Admin authority and test interrupted placements. |
| 5.1 | Private journal and attendance intervals | 4.3 | Split shifts survive reload. Overnight, off-schedule and held dates are checked. |
| 5.2 | WAR generation, signed evidence, weekly decisions and Ledger | 5.1 | Private notes remain untouched. Returned weeks receive no credit until approved. |
| 5.3 | Evidence provenance, approved corrections and official totals | 5.2 | Reconcile Student and assigned Adviser totals. Exclude individual totals from Admin access. No duplicated carry-over. |
| 6.1 | Certificate, student-visible PEF, Narrative Report and final queue | 5.3 | Independent approvals, no confidential export and no premature completion |
| 6.2 | Adviser completion, history, summary and limited access | 6.1 | Use the final Narrative recording date. Deny reopening. Earlier placements remain accessible. |
| 7.1 | Integrated tests, policy validation and release evidence | 6.2 | Both pathways, denial cases, interrupted journey and production safeguards verified |

## Parallel dispatch

| Window | Independent Pi assignments | Join condition |
| --- | --- | --- |
| Completed first wave | 0.1 plan closeout, 0.2 synthetic data and 0.3 independent checks | 0.3 runs after 0.2 writes the data |
| Design review | 0.6 recruitment, 0.7 OJT and 0.8 Home and records | One shell owner connects links after the screens pass review |
| Foundations | 1.2 identity, 1.3 files and 1.4 communication | Approve public interfaces and serialize schema work first |
| Recruitment | 2.1 then 2.2, alongside 3.1 then 3.2 and 2.3 | Integrate at 3.3. Start 4.2 as capacity permits after 1.5. |
| Academic work | Split data reads, authorized reviewer actions and fixture-based tests within a package | Keep approval, time credit and corrections under a single transaction owner |

Use one Pi integration writer for shared navigation, root layouts, shared contracts, Prisma migrations, package exports and layer wiring. That writer implements the main thread’s integration instructions. Feature workers own only their assigned feature directories and tests. If two assignments need one file, queue the second change. Never let concurrent workers format the entire tree.

## Dispatch and review contract

The main thread supplies the ID, prerequisites, exact file allowlist, exclusions, existing source of truth, visible copy, component choices, layout, breakpoints, state transitions and acceptance checks. Pi returns changed paths, commands, results, screenshots where relevant and unresolved facts. No Pi worker decides UI or delegates further. The main thread inspects evidence, sends precise fixes back to Pi and updates this tracker after acceptance.

## Release checks

- Use the [plan](student-portal.md) for detailed business rules and per-round acceptance cases. Attach the applicable request, reviewer, notification and exception path to every production flow.
- For production code, prepare fresh worktrees as documented. Verify use cases against real disposable databases, pure invariants with focused tests and changed browser flows against the guarded test environment. Use the repository check command in isolation and inspect its autofixes. No Playwright against the development database.
- Verify keyboard order, focus return, long content, errors, pending states, narrow screens, light and dark modes and reduced motion. Record the affected route, state and width with each defect and retest.
- No live student rollout until cross-role handoffs, file protection, institutional authority, verification evidence, emergency contacts, retention, privacy, signing and evaluation policy are confirmed. Preserve historical data. Do not infer approvals or missing signatures.

## Company Representative integration

Use the [shared acceptance checks](employer-portal-wbs.md#shared-acceptance-checks) for paired evidence. Read the [lifecycle](recruitment-lifecycle.md), [handoffs](cross-portal-workflows.md), [visibility rules](permissions-and-visibility.md) and [notifications](notification-matrix.md) before changing either side. Existing prototype evidence covers the earlier design only. Verify student-entered schedules and supervisor details before clearance. Recheck immediate representative file denial after rejection or withdrawal, draft autosave, the school document minimum, branch selection, independent deadlines and generic competing closures.

Verify application withdrawal before confirmation and no exit request after confirmation. Preserve official time during holds.

## BSIS work and acceptance

The earlier prototype fixtures illustrate prior states. Use the [current BSIS scenarios](bsis-ojt-cross-role-draft.md#acceptance-walkthroughs) for IS 181.

- 4.1–4.3. Test four external steps, submission modes, reviewed alternative terms, shared coverage and Week 1 with pending SCR.
- 5.1–5.3. Test Sunday boundaries, net intervals, weekly rest, accumulated signed reports, overtime authorization and segmented Home versus detailed totals. Verify the Ledger has no credit effect.
- 6.1–6.2. Verify PEF access at 430, student scan and own score before 486. Check monthly DTR, company ID, photographs, pre-check and softbound settings. Reject premature completion. Reuse [Adviser checks](ojt-adviser-portal-wbs.md#bsis-acceptance-checks).

## Round 8 checks

Verify the [paired Adviser scenarios](ojt-adviser-portal-wbs.md#round-8-acceptance) on either placement path. Distinguish the Narrative appendix scan from physical delivery.

## Cross-role acceptance checks

Verify the same deployment date on both paths. When a WAR drops from 435 to 425 credited hours, keep unlocked PEF access and prior signatures. Block final completion below the target. Cancel vacancy-affected interviews without rejecting the application. Show Ask a question only on Adviser notices.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
