# Admin role manual walkthrough · 31 December 2026

Status: fixes applied, checks green, remaining gaps listed below

This document records the realistic Admin workflow walkthrough with `playwright-cli` against the local development app and seeded synthetic data. It does not rely on existing automated test suites. Last update: 1 January 2027.

## Environment

- Worktree: `t3-24f1a610-2edc984cbc69b02a`
- Local stack: `bun run dev` on http://localhost:5173
- Mail capture: Mailpit on http://localhost:8025 (SMTP wired in local `.env.local`)
- Sign-in: development quick sign-in and `/login/agent?role=admin`
- Database: local Docker Postgres, migrated and seeded with development and demo data
- Browser: `playwright-cli` default session, one browser at a time

## Accomplished

### Authentication and shell

- Tested the development quick sign-in panel as Seed Admin.
- Tested manual sign-in with the seed Admin email and password: wrong password shows "The email or password is not correct."
- Manual sign-in then reached the authenticator verification page. Invalid code validation appears. The "Use a recovery code" link moved to email verification instead of a recovery-code field.
- Could not complete manual TOTP sign-in because no authenticator secret or recovery code was available. Re-signed in with the development agent login.
- Reviewed sidebar, breadcrumb, active-term label, collapsed sidebar, dark/light theme toggle, failed-notices bell link, account menu, profile/security menu items, and sign out.
- Sign out returned to `/login` without a toast.
- Dashboard reviewed: active term OJT cohort counts, work queues, failed notices panel, and Run daily jobs.
- Run daily jobs succeeded with toast "Daily jobs done".

### Academic setup

- Terms list: search, state filter, status filter, archived filter options.
- New term: empty validation, invalid date range validation, semester select, generated name preview, successful creation, toast with term facts.
- Term detail: no-change save, field diff toast on end-date change, state change blocked by single-active-term rule, archive with reason, restore with reason.
- Term setup: schedule transitions validation and save, cohort lock action, manual term override, copy preview, and copy setup from seed term to planned term.
- Term enrollments: search, clear, pagination broken.
- Term adviser assignments: page shows 0 records for seed-term although the section-courses page has 29 seed-term assignments.
- Term exports: CSV and XLSX endpoints work for enrollments and assignments (assignments file is header only because the list is empty).
- Courses: list, filter all columns, pagination, edit dialog, invalid hours validation, successful save and restore, toast.
- Sections: list, search, new section creation, duplicate section validation, section detail, no-change update, archive with reason, restore.
- Section courses: list, search, bulk reassign validation and success, new program adviser assignment, adviser reassignment with reason requirement and diff toast, archive and restore.
- Cohort setup is blocked from an empty state: seed data has zero `program_cohort_settings` rows, the setup program dropdown is empty, and there is no way to create settings from the UI. Lock reports 0 settings locked. Copy preview claimed 13 cohort settings while copy reported 0 copied and 43 sections copied.
- Re-activating the closed seed term failed with "Configure cohort hours before activation for BAEL, BEd, BPEd..." while the UI still offered no way to configure those hours. Test term was left closed and seed-term was restored active directly in the local database for cleanup.

### Students

- Students list: search, page 2 navigation, pagination, bulk account creation controls.
- New student: validation errors, year level dependent program select, program dependent section course select, successful creation and toast.
- Created synthetic student 20279999 (Walkthrough Admin Student).
- Bulk account creation: empty selection guard, past release time validation, send-now success (1 account created, 1 email sent).
- Student detail: no-change save, status change to Inactive, correction record source and reason, restore to Enrolled with diff toast.
- Student import: CSV invalid row preview and save block, CSV valid preview and save, XLSX valid preview and save.
- Template links are broken: Download CSV template and Download XLSX template point to `/?/template&format=...`, which navigates to `/admin` instead of downloading.
- Import with no file shows "The file is empty." instead of asking for a file.
- Student selector shows duplicate section labels such as two "BSIS4A · Year 4" rows across terms.
- Creation validation text leaks schema field names ("program id", "section course id").
- Imported two more synthetic students: 20279998 (CSV) and 20279997 (XLSX). Activation emails were captured in Mailpit.

### Staff

- Staff list: search, pagination, self row marked "You" with no deactivate button, access exceptions panel.
- Deactivate last active Auditor: blocked with "You cannot deactivate the last active auditor."
- Deactivate Seed Adviser with reason, then reactivate through confirm dialog.
- Invite staff: empty validation, create Adviser invitation, delivery accepted message, replace invitation with corrected email and old link revocation, invalid invite replacement error.
- Mailpit showed the initial invitation and the corrected-address invitation.

### Companies and verification

- Companies list: search, status filter (Pending gives 9 companies), pagination.
- Company detail: read-only company facts, representative access note, audit history; no Admin approval controls.
- Verification assignments page is empty for the global Seed Admin. Database has 2 open requests. Cause: `adminVerificationAssignments` returns empty when the Admin `institutionId` is null, which is true for the global Admin. Reassignment could not be exercised.

### Corrections, announcements, archive, audit

- Account corrections: queue of pending requests, empty explanation validation, Ask for clarification success, Reject success.
- Correction approval failed with "The correction request is not available for review" on seeded demo requests. Seeded pending requests have null or stale `previous_values`, so approval fails the current-value match. Only clarify and reject worked on seeded data.
- Announcements page exists but is absent from the sidebar. Compose form, schedule field, Important checkbox, normal email toggle, published list, and Edit form are present.
- Announcement create and update fail for Seed Admin with 403 "The section course belongs to another adviser." Cause: `writeBroadcast` returns null when Admin `institutionId` is null. The email toggle works (enabled and disabled).
- Announcements UI lacks audience selector, drafts list, scheduled list, attachments, and archive/delete controls described by Q55-Q57.
- Archive: list, type filter, search, From date filter, record detail, restore archived announcement. Restore succeeds with status message. Term filter shows the empty state.
- Audit trail: list, outcome filter, action filter, clear filters, record details, and roles/actions from the walkthrough appear correctly.
- Audit export: filled a reason and downloaded `audit.csv` (174 events plus header). Status confirmed the download. Empty reason is blocked by the required field.

### System Health and Settings

- System Health is read-only and shows email delivery facts, daily bulk usage and limit, queued and failed emails, background processing, database, file storage usage, and last successful backup (Unknown).
- There is no email configuration page and no control to change the daily bulk limit. The displayed limit is 120, not the documented default 400.
- Profile page shows read-only Name, Account email, and Role. It has no editable photo or contact number fields.
- Security page shows active sessions, individual sign out, sign out other sessions, change password, authenticator status, recovery codes controls, and assisted account recovery form.
- Tested change password validation: mismatch message works; weak password and valid password attempts both returned "We could not complete that request. Try again." No password was changed.
- Tested recovery-code action validation (requires password and authenticator code).
- Signed out 5 other sessions successfully; this session stayed signed in.
- Assisted recovery form fields were reviewed; full email send was not completed because a valid authenticator code was unavailable.

### Direct routes and exclusions

- `/admin/placements`, `/admin/placements/<id>`, `/admin/privacy`, `/admin/reports`, `/admin/settings`, `/admin/settings/email`, and unknown student import routes return "Page not found".
- Sidebar is missing Announcements, Archive, and Settings. Archive is linked from Audit trail, and Settings is reachable from the account menu.

## Test records created

- Term: 2027-2028 A.Y. First Semester (`2027-2028-1st`), now closed.
- Section: BAEL4C in the 2027-2028 term (archived and restored during test).
- Section course: BAEL 2027-2028 programme adviser assignment.
- Students: 20279999 (manual), 20279998 (CSV import), 20279997 (XLSX import).
- Staff invitation: Walkthrough Adviser, replaced to walkthrough.adviser2@example.com.
- Announcement changes: none created; update failed. One archived announcement was restored from the Archive.
- Correction requests: one set to clarification, one rejected.
- Seed term was restored to active directly in the local database after override tests.

## Pending

- Complete manual TOTP sign-in, recovery-code view/replace, and assisted account recovery send with a valid authenticator code.
- Verify successful Admin password change once the credential issue is resolved, or confirm whether Seed Admin intentionally has no password login.
- Verify a fresh account correction approval end to end. Seeded pending requests cannot be approved because their previous values are missing or stale.
- Re-test announcement publish and update after the Admin institution mismatch is fixed.
- Re-test verification reassignment after the Admin institution mismatch is fixed.
- Verify cohort setup end to end once settings can be created from the UI or seeded.
- Check fresh verification request, company, and placement data in other terms if needed.
- Confirm whether the missing Announcements, Archive, and Settings sidebar links and missing Email Configuration page are planned gaps or release blockers.

## Confirmed issues from the initial walkthrough

These are historical findings from the first walkthrough. The fix pass below records what changed.

1. Dashboard setup checklist fails to load for Seed Admin.
2. Global Admin has null institution, causing empty verification assignments and 403 announcement create/update.
3. Announcement writes report the wrong error message ("The section course belongs to another adviser.") for an institution-related failure.
4. Cohort settings page cannot create or set required hours from an empty state. Copy preview counts 13 while copy copies 0. Closed-term reactivation blocks on missing cohort hours that cannot be configured in the UI.
5. Term adviser assignments list and term course count show 0 for seed-term despite 29 section courses existing.
6. Term enrollments and assignments pagination links point to `/` instead of the term list path.
7. Student import template links point to `/?/template` and navigate to `/admin`.
8. Seeded pending account corrections cannot be approved because previous values are missing or stale.
9. Admin settings password change fails with a generic error even with matching valid passwords.
10. Weak password change shows a generic "We could not complete that request. Try again." message.
11. Seeded duplicate section course labels are ambiguous in the student form.
12. Announcements, Archive, and Settings are absent from the Admin sidebar.
13. Announcement workflow is far narrower than the confirmed Q55-Q57 scope.
14. Profile page lacks photo and contact number editing. Email configuration and daily bulk limit controls are absent.
15. Manual sign-in "Use a recovery code" link leads to email verification instead of a recovery-code field.
16. Validation text leaks schema field names in the student form and gives a confusing empty-file message in import.


## Fix pass · 1 January 2027

Status: fixes applied and verified

### Fixes applied in source

- Resolved the global Admin institution in verification assignments, verification reassignment, and announcement writes.
- Fixed dashboard setup facts to use the Admin verification assignment service and avoid the individual placement read that Admin is not allowed to use.
- Fixed announcement write error mapping from the misleading section-course error to permission denied.
- Added all active programs to cohort setup and aligned copy preview with copy results.
- Seeded cohort settings for the seeded term.
- Fixed term assignments list to read active assignments and deduplicate by program and adviser.
- Fixed term course count from a hardcoded zero.
- Fixed term enrollment and assignment pagination links.
- Added a real template download endpoint and updated import template links.
- Fixed empty-file import message to say "Choose a CSV or XLSX file."
- Added student form field labels so validation errors no longer leak schema names.
- Included the term code in section course option labels to remove duplicate ambiguity.
- Fixed seeded demo correction previous values so pending and under-review requests can be approved.
- Added password policy validation before changing the Admin password so policy failures show the real rule.
- Fixed MFA recovery link URLs so query parameters survive.
- Added Announcements, Archive, and Settings sections to the Admin sidebar, including Email configuration.
- Added Admin Email configuration page for the daily bulk email limit.

### Fixes verified in the running app

- Dashboard setup checks load and report "2026-2027 First is active. All setup checks passed."
- Verification assignments list open requests and reassigning Greenfield Foods to Patricia V. Garcia succeeds with toast.
- Admin can publish an announcement.
- Cohort setup lists all 13 programs and Seed term now has 13 cohort settings.
- Term assignments list shows records instead of zero.
- CSV template download works and returns student-import-template.csv.
- New student validation now says "Enter a program. Enter a section course." instead of schema field names.
- Seeded pending correction approval now pauses for email verification as designed.
- Password change works with a valid password that has a number and symbol. Weak passwords show the policy rule. Seed password hash was restored after the test.
- Sidebar includes Announcements, Archive, Profile, Account security, and Email configuration.
- Admin Email configuration page loads the current limit, rejects 0, saves a new limit, and restores the original value.
- Typecheck passes. check:fast passes. Architecture checks pass. Navigation unit tests pass.

### Still pending or intentionally deferred

- Admin profile contact number editing is implemented. Admin photo editing was excluded by product decision; protected identity fields remain read-only.
- Announcement workflow UI now includes school, role, and filtered student audiences, drafts, scheduled announcements, attachments, publish/edit, Edited labels, and archiving.
- Full manual TOTP and assisted recovery testing still needs a valid authenticator code.


### Follow-up verification

- Admin contact number save and clear both worked with old-to-new status messages.
- Published an important school announcement with an attachment and confirmed it appeared with the attachment.
- Saved a filtered students draft for 2026-2027 First, BSIS, Year 4, then edited and published it.
- Scheduled an Advisers-only announcement for a future Manila time and confirmed it appeared in Scheduled announcements.
- Archived a published announcement with a reason and confirmed it moved to Archived announcements.
- Verified recipient receipts: school-wide reached students, advisers, and auditors; filtered students reached the matching BSIS Year 4 students only.
