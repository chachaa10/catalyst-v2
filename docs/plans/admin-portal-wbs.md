---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Admin implementation plan

Planning only. Follow the [confirmed scope](admin-portal.md#round-8-decisions). Reuse the existing Admin routes where they fit.

## Manual walkthrough status · 1 January 2027

The [Admin gaps tracker](admin-portal-open-gaps.md#manual-walkthrough-update--1-january-2027) records the 1 January 2027 walkthrough and follow-up fixes. Communications work includes Admin announcement audiences, drafts, scheduling, attachments, editing, Edited labels and archiving. Settings includes Profile contact number and Email configuration. Announcements, Archive and Settings appear in the Admin sidebar. Admin photo editing was excluded by product decision. The acceptance checks below remain the planning reference and are not all automated or manually certified for release.

| Work | Depends on | Acceptance example |
| --- | --- | --- |
| 1. Staff identity and recovery | Q1–2 | Enforce the selected Admin limit at invitation and activation, require TOTP and reject self-deactivation. |
| 2. Staff access and continuity | 1, Q3 | Concurrent deactivations cannot remove the final Auditor. Unfinished reviews return to the queue exactly once. Block Adviser deactivation until all dependent students have a replacement. |
| 3. Programs and term setup | Q17–24 | A pre-lock BSIS override reaches all applicable sections. Later edits cannot change locked targets. |
| 4. Student records and enrollment | 3, Q25–37 | Detect duplicate eight-digit IDs and emails. Preserve past enrollment on official re-enrollment. |
| 5. Assignments and rollover | 2–4 | One BSIS assignment covers sections A, B and newly added C. Reject competing owners and unrelated programs. Next-term enrollment leaves unfinished OJT with its original Adviser. |
| 6. Company and placement oversight | Q4–5 | Deny Admin termination and verification decisions through direct requests. Verify aggregate counts cannot open student placement lists. Deny individual progress via direct URLs, files and exports while preserving enrollment management. |
| 7. Requests and audit | 1 | Omit unstaffed privacy intake under Q52. Preserve correction decisions and deny self-approval. |
| 8. Communications and operations | Q6, Q55–61 | Resolve announcement audiences at publication. Verify System Health is read-only. A failed email leaves the underlying action intact. Exclude PEF scores from exports. |
| 9. Portal review | 1–8 | Walk through term setup, missing assignments, staff replacement and unfinished OJT across the five roles. Verify active and archived records follow the same access rules. |

## Account lifecycle acceptance checks

- Test individual and bulk creation with personal email. Require link verification, permanent password setup and first-login email OTP in order. Reject reused activation links. Reject expired student and staff invitations at the three-day boundary.
- Test self-service reset and assisted temporary password recovery separately. Recovery safeguards include single use, forced replacement and no passwords in audit logs. Verify sole Admin recovery independently.
- Require reasons for manual student access changes. Test limited access until automatic deactivation six calendar months after official graduation and verify semester closure alone never triggers it. Preserve historical records.
- Verify recovery assistance cannot grant Admin control of Company Representative account status.

## Academic setup acceptance checks

- Verify 13 editable programs, one OJT course per program and curriculum, and no implicit hours for unconfigured offerings. Test Admin and Adviser permissions separately for original and copied settings.
- Test automatic and manual transitions including Mid Year. Never activate two terms or bypass locked hours. Confirm copied section structures contain no people, assignments or internship history.

## Import and delivery checks

- For both formats, reject an entire batch with one invalid row. Ensure no section, account, enrollment or activation survives a failed commit. Verify confirmed missing sections and returning accounts on a corrected retry.
- Simulate deferred release, worker restart, sender quota exhaustion, transient failure, permanent rejection and ambiguous SMTP timeout. Preserve completed sends. Verify delayed credentials retain three days and intentional reissue invalidates old activation links.

- Verify the default 400 daily bulk limit and Admin changes across batches and restarts. Test recovery priority with bulk capacity exhausted and sender capacity available. Check failure counts, address correction, individual and bulk retries and expired invitation reissue in import history.

## Staff acceptance checks

- Accept both personal and institutional staff email. Verify invitation expiry, resend and lifecycle states.
- Preview all sections of the selected program. Require a reason and confirmation for replacement. Verify handoff history and notices to both Advisers and affected students without restoring former access.
- Test Upcoming and Active assignments. Reactivating an Adviser must not restore previous programs.
- Verify activated Auditors can claim school-wide work immediately. Limit Admin reassignment details to company name, current Auditor and review status.

## Corrections and audit checks

- Use school records first. Require a source, reason, history and user notice for direct corrections. Preserve new email verification and deny self-approval.
- Verify read-only audit access across account changes, security, imports, academic configuration, assignments, delivery failures and settings. Exclude private messages, journals, files, passwords and OTPs from views and exports. Require a reason for filtered CSV exports and record each export.

## Communications and operations checks

- Change enrollment after scheduling and before publication. Verify recipients at publication, exclude representatives and honor the email choice, preferences and limits.
- Check CSV and XLSX against filtered enrollment and assignment lists. Verify no dedicated Reports page, individual internship details or dashboard drill-downs. Audit exports remain CSV only.
- Exercise each Q60 signal with missing telemetry. Verify Unknown, one in-app alert per unresolved incident and a fresh alert on recurrence after resolution.

## Final portal checks

- Compare navigation against Q64–66, including the centralized Archive. Verify archive searches cannot reveal restricted evidence or individual internship progress.
- Count a student with multiple applications once per selected term. Keep action links separate from aggregate counts.
- Test protected profile fields, system-managed role permissions, TOTP, replacement recovery codes, session revocation and sensitive-action reauthentication. Check Q69 exclusions through direct requests as well as navigation.

## Cross-role acceptance checks

Provision the sole Admin without an invitation. Reject invalid graduation in individual and batch flows. Verify With Placement includes both sources, excludes applications alone and attributes late completion to the original cohort. Test centralized Archive actor, reason, date filters and eligible restoration without permanent deletion.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
