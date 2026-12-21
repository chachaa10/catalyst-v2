BEGIN;

DELETE FROM announcement_files WHERE announcement_id IN (SELECT id FROM announcements WHERE slug LIKE 'm2-ann-%');
DELETE FROM announcements WHERE slug LIKE 'm2-ann-%';
DELETE FROM placement_change_requests WHERE placement_id IN (SELECT id FROM placements WHERE slug LIKE 'm2-%');
DELETE FROM weekly_reports WHERE placement_id IN (SELECT id FROM placements WHERE slug LIKE 'm2-%');
DELETE FROM time_records WHERE placement_id IN (SELECT id FROM placements WHERE slug LIKE 'm2-%');
DELETE FROM document_submissions WHERE placement_id IN (SELECT id FROM placements WHERE slug LIKE 'm2-%');
DELETE FROM placements WHERE slug LIKE 'm2-%';
DELETE FROM requirement_templates WHERE requirement_id IN (SELECT id FROM requirements WHERE slug IN ('endorsement-letter','company-acceptance-form','weekly-accomplishment-report','scr','ledger','performance-evaluation-form','moa'));
DELETE FROM requirements WHERE slug LIKE 'm2-req-%';
DELETE FROM files WHERE slug LIKE 'm2-file-%';

INSERT INTO files (slug, storage_key, original_filename, mime_type, size_bytes, uploaded_by_id, visibility, scan_status, created_at)
VALUES
  ('m2-file-acceptance-v1', 'm2/acceptance-v1/original', 'Company-Acceptance-Form-signed.pdf', 'application/pdf', 284112, 5, 'private', 'clean', '2026-11-05 02:00:00+00'),
  ('m2-file-moa-v1', 'm2/moa-v1/original', 'Memorandum-of-Agreement-signed.pdf', 'application/pdf', 412880, 5, 'private', 'clean', '2026-11-05 02:10:00+00'),
  ('m2-file-scr-v1', 'm2/scr-v1/original', 'Statement-of-Co-Responsibility-v1.pdf', 'application/pdf', 356200, 5, 'private', 'clean', '2026-11-11 03:00:00+00'),
  ('m2-file-endorsement-draft', 'm2/endorsement-draft/original', 'Endorsement-Letter-draft.pdf', 'application/pdf', 190400, 5, 'private', 'clean', '2026-11-20 04:00:00+00'),
  ('m2-file-war-requirement', 'm2/war-requirement/original', 'Weekly-Accomplishment-Report-week-2.pdf', 'application/pdf', 220500, 5, 'private', 'clean', '2026-12-16 05:00:00+00'),
  ('m2-file-demo10-moa-under-review', 'm2/demo10-moa-under-review/original', 'Memorandum-of-Agreement-review.pdf', 'application/pdf', 402100, 5, 'private', 'clean', '2026-12-12 02:00:00+00'),
  ('m2-file-demo10-endorsement-rejected', 'm2/demo10-endorsement-rejected/original', 'Endorsement-letter-rejected.pdf', 'application/pdf', 188300, 5, 'private', 'clean', '2026-12-08 02:00:00+00'),
  ('m2-file-war-week1', 'm2/war-week1/original', 'WAR-Week-1-signed.pdf', 'application/pdf', 201200, 5, 'private', 'clean', '2026-11-09 08:00:00+00'),
  ('m2-file-war-week2', 'm2/war-week2/original', 'WAR-Week-2-signed.pdf', 'application/pdf', 205300, 5, 'private', 'clean', '2026-11-16 08:00:00+00'),
  ('m2-file-war-week3', 'm2/war-week3/original', 'WAR-Week-3-signed.pdf', 'application/pdf', 208700, 5, 'private', 'clean', '2026-11-23 08:00:00+00'),
  ('m2-file-war-week4', 'm2/war-week4/original', 'WAR-Week-4-returned.pdf', 'application/pdf', 199600, 5, 'private', 'clean', '2026-11-30 08:00:00+00'),
  ('m2-file-certificate', 'm2/certificate/original', 'Certificate-of-Completion-prior-placement.pdf', 'application/pdf', 342900, 5, 'private', 'clean', '2026-07-14 03:00:00+00'),
  ('m2-file-narrative', 'm2/narrative/original', 'Narrative-Report-prior-placement.pdf', 'application/pdf', 512300, 5, 'private', 'clean', '2026-07-13 03:00:00+00'),
  ('m2-file-tpl-endorsement', 'm2/tpl-endorsement/original', 'OJT-Endorsement-Letter-Template-v1.pdf', 'application/pdf', 118000, 3, 'private', 'clean', '2026-11-01 01:00:00+00'),
  ('m2-file-tpl-acceptance', 'm2/tpl-acceptance/original', 'Company-Acceptance-Form-Template-v1.pdf', 'application/pdf', 121500, 3, 'private', 'clean', '2026-11-01 01:05:00+00'),
  ('m2-file-tpl-scr', 'm2/tpl-scr/original', 'Statement-of-Co-Responsibility-Template-v1.pdf', 'application/pdf', 132400, 3, 'private', 'clean', '2026-11-01 01:10:00+00'),
  ('m2-file-tpl-ledger', 'm2/tpl-ledger/original', 'Apprentice-Ledger-Template-v1.pdf', 'application/pdf', 127800, 3, 'private', 'clean', '2026-11-01 01:15:00+00'),
  ('m2-file-tpl-war', 'm2/tpl-war/original', 'Weekly-Accomplishment-Report-Template-v1.pdf', 'application/pdf', 134200, 3, 'private', 'clean', '2026-11-01 01:20:00+00'),
  ('m2-file-tpl-pef', 'm2/tpl-pef/original', 'Performance-Evaluation-Form-Template-v1.pdf', 'application/pdf', 140900, 3, 'private', 'clean', '2026-11-01 01:25:00+00'),
  ('m2-file-tpl-moa', 'm2/tpl-moa/original', 'Memorandum-of-Agreement-Template-v1.pdf', 'application/pdf', 152300, 3, 'private', 'clean', '2026-11-01 01:30:00+00'),
  ('m2-file-ann-orientation', 'm2/ann-orientation/original', 'OJT-Completion-Briefing-2027.pdf', 'application/pdf', 512000, 1, 'private', 'clean', '2026-12-15 01:00:00+00'),
  ('m2-file-ann-scr-checklist', 'm2/ann-scr-checklist/original', 'SCR-Checklist-and-Signature-Guide.pdf', 'application/pdf', 264500, 3, 'private', 'clean', '2026-12-18 02:00:00+00');

INSERT INTO requirements (slug, name, instructions, scope_term_id, scope_program_id, scope_year_level, scope_section_id, stage, is_required, deadline, frequency, allowed_file_formats, version_no, is_current, status, created_by_id, created_at, updated_at)
VALUES
  ('m2-req-safety-checklist', 'Safety and Workplace Orientation Checklist', 'Download the checklist, complete it with your supervisor, and upload the signed PDF.', 1, 11, 4, 6, 'during', true, '2026-12-23', 'once', 'PDF', 1, true, 'active', 1, '2026-12-01 01:00:00+00', '2026-12-01 01:00:00+00'),
  ('m2-req-midterm-memo', 'Midterm Reflection Memo', 'Write a short reflection on your first month of duties and upload the signed PDF.', 1, 11, 4, 6, 'during', true, '2026-12-10', 'once', 'PDF', 1, true, 'active', 1, '2026-12-01 01:05:00+00', '2026-12-01 01:05:00+00'),
  ('m2-req-supervisor-confirmation', 'Supervisor Confirmation of Duties', 'Ask your supervisor to confirm your current duties and upload the signed confirmation.', 1, 11, 4, 6, 'during', true, '2026-12-27', 'once', 'PDF', 1, true, 'active', 1, '2026-12-01 01:10:00+00', '2026-12-01 01:10:00+00'),
  ('m2-req-final-reflection', 'Final Reflection Summary', 'Optional summary of the full placement experience. Upload a PDF after your approved hours reach the target.', 1, 11, 4, 6, 'completion', false, '2027-01-10', 'once', 'PDF', 1, true, 'active', 1, '2026-12-01 01:15:00+00', '2026-12-01 01:15:00+00');

INSERT INTO requirement_templates (slug, requirement_id, file_id, version_no, uploaded_by_id, created_at)
SELECT 'm2-retpl-' || r.slug, r.id, f.id, 1, 3, f.created_at
FROM requirements r
JOIN files f ON f.slug = CASE r.slug
  WHEN 'endorsement-letter' THEN 'm2-file-tpl-endorsement'
  WHEN 'company-acceptance-form' THEN 'm2-file-tpl-acceptance'
  WHEN 'scr' THEN 'm2-file-tpl-scr'
  WHEN 'ledger' THEN 'm2-file-tpl-ledger'
  WHEN 'weekly-accomplishment-report' THEN 'm2-file-tpl-war'
  WHEN 'performance-evaluation-form' THEN 'm2-file-tpl-pef'
  WHEN 'moa' THEN 'm2-file-tpl-moa'
END
WHERE r.slug IN ('endorsement-letter','company-acceptance-form','scr','ledger','weekly-accomplishment-report','performance-evaluation-form','moa');

INSERT INTO placements (slug, student_id, source, company_id, enrollment_id, program_id, section_id, adviser_id, position_title, work_location, work_arrangement, schedule, supervisor_name, supervisor_contact, required_hours_snapshot, carry_over_minutes, status, confirmed_at, official_start_date, official_completion_date, deployed_at, completed_at, created_at, updated_at)
VALUES
  ('m2-prior-placement', 5, 'external', 2, 1, 11, 6, 3, 'IT Support Intern', 'Quezon City', 'onsite', 'Monday to Friday, 8:00 a.m. to 5:00 p.m.', 'Ramon Cruz', '+63 917 555 0142', 300, 0, 'completed', '2026-05-25 01:00:00+00', '2026-06-01', '2026-07-15', '2026-06-01 01:00:00+00', '2026-07-16 02:00:00+00', '2026-05-25 01:00:00+00', '2026-07-16 02:00:00+00'),
  ('m2-current-placement', 5, 'internal', 1, 1, 11, 6, 3, 'Junior Systems Analyst', 'Makati City', 'onsite', 'Monday to Friday, 8:00 a.m. to 5:00 p.m.', 'Engr. Liza Ramos', 'liza.ramos@scenario.example', 480, 2400, 'active', '2026-09-01 01:00:00+00', '2026-09-07', '2026-12-22', '2026-09-07 01:00:00+00', NULL, '2026-09-01 01:00:00+00', '2026-12-18 01:00:00+00');

INSERT INTO placement_change_requests (slug, placement_id, request_type, requested_by_id, reason, proposed_changes, previous_values, applied_values, status, reviewer_id, review_reason, carry_over_minutes_approved, resulting_placement_id, decided_at, created_at, updated_at)
SELECT 'm2-transfer-request', prior.id, 'transfer', 5,
  'The first host ended the internship early. Transfer to a role that matches the BSIS program outcomes.',
  '{"carryOverMinutes":2400}'::jsonb, '{"placement":"m2-prior-placement"}'::jsonb,
  jsonb_build_object('resultingPlacement', curr.id, 'carryOverMinutes', 2400),
  'approved', 3, 'Approved 40 hours of carry-over from the prior placement.', 2400, curr.id,
  '2026-09-01 01:30:00+00', '2026-08-28 01:00:00+00', '2026-09-01 01:30:00+00'
FROM placements prior, placements curr
WHERE prior.slug = 'm2-prior-placement' AND curr.slug = 'm2-current-placement';

INSERT INTO time_records (slug, placement_id, student_id, work_date, time_in, time_out, break_minutes, rendered_minutes, status, reviewed_by_id, reviewed_at, submitted_at, created_at, updated_at)
SELECT
  'm2-tr-prior-' || to_char(d, 'YYYYMMDD'),
  p.id, 5, d::date,
  ((d::text || ' 01:00:00+00')::timestamptz),
  ((d::text || ' 13:00:00+00')::timestamptz),
  0, 720, 'approved', 3, ((d::text || ' 14:00:00+00')::timestamptz), ((d::text || ' 13:30:00+00')::timestamptz),
  ((d::text || ' 13:30:00+00')::timestamptz), ((d::text || ' 14:00:00+00')::timestamptz)
FROM placements p
CROSS JOIN LATERAL (
  SELECT generate_series('2026-06-01'::date, '2026-07-03'::date, '1 day')::date AS d
) days
WHERE p.slug = 'm2-prior-placement' AND extract(isodow FROM days.d) < 6;

INSERT INTO time_records (slug, placement_id, student_id, work_date, time_in, time_out, break_minutes, rendered_minutes, status, reviewed_by_id, reviewed_at, submitted_at, created_at, updated_at)
SELECT
  'm2-tr-approved-' || to_char(d, 'YYYYMMDD'),
  p.id, 5, d::date,
  ((d::text || ' 01:00:00+00')::timestamptz),
  ((d::text || ' 10:00:00+00')::timestamptz),
  60, 480, 'approved', 3, ((d::text || ' 12:00:00+00')::timestamptz), ((d::text || ' 11:00:00+00')::timestamptz),
  ((d::text || ' 11:00:00+00')::timestamptz), ((d::text || ' 12:00:00+00')::timestamptz)
FROM placements p
CROSS JOIN LATERAL (
  SELECT generate_series('2026-11-02'::date, '2026-12-11'::date, '1 day')::date AS d
) days
WHERE p.slug = 'm2-current-placement' AND extract(isodow FROM days.d) < 6;

INSERT INTO time_records (slug, placement_id, student_id, work_date, time_in, time_out, break_minutes, rendered_minutes, status, submitted_at, created_at, updated_at)
SELECT
  'm2-tr-pending-' || to_char(d, 'YYYYMMDD'),
  p.id, 5, d::date,
  ((d::text || ' 01:00:00+00')::timestamptz),
  ((d::text || ' 10:00:00+00')::timestamptz),
  60, 480, 'submitted', '2026-12-17 02:00:00+00', '2026-12-16 09:00:00+00', '2026-12-17 02:00:00+00'
FROM placements p
CROSS JOIN (VALUES ('2026-12-14'::date), ('2026-12-15'::date), ('2026-12-16'::date)) AS pending(d)
WHERE p.slug = 'm2-current-placement';

INSERT INTO time_records (slug, placement_id, student_id, work_date, time_in, time_out, break_minutes, rendered_minutes, status, reviewed_by_id, review_reason, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-tr-rejected-1', p.id, 5, '2026-12-17', '2026-12-17 01:00:00+00', '2026-12-17 11:00:00+00', 60, 540, 'rejected', 3, 'The time out falls after the approved shift end.', '2026-12-17 03:00:00+00', '2026-12-18 02:00:00+00', '2026-12-17 03:00:00+00', '2026-12-18 02:00:00+00'
FROM placements p WHERE p.slug = 'm2-current-placement';

INSERT INTO time_records (slug, placement_id, student_id, work_date, time_in, time_out, break_minutes, rendered_minutes, status, reviewed_by_id, review_reason, revision_of_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-tr-correction-1', p.id, 5, '2026-12-17', '2026-12-17 01:00:00+00', '2026-12-17 10:00:00+00', 60, 480, 'needs_revision', 3, 'Correct the time out to 6:00 p.m. and resubmit.', tr.id, '2026-12-18 01:00:00+00', '2026-12-18 03:00:00+00', '2026-12-18 01:00:00+00', '2026-12-18 03:00:00+00'
FROM placements p JOIN time_records tr ON tr.slug = 'm2-tr-rejected-1'
WHERE p.slug = 'm2-current-placement';

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, supporting_file_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-war-week1', p.id, 5, '2026-11-02', '2026-11-08', 'Completed onboarding tickets and prepared the weekly system health summary.', 'Ticket triage, system monitoring', f.id, 'approved', 3, NULL, '2026-11-09 08:00:00+00', '2026-11-10 02:00:00+00', '2026-11-09 07:30:00+00', '2026-11-10 02:00:00+00'
FROM placements p JOIN files f ON f.slug = 'm2-file-war-week1' WHERE p.slug = 'm2-current-placement';

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, supporting_file_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-war-week2', p.id, 5, '2026-11-09', '2026-11-15', 'Documented three support workflows and tested the backup checklist.', 'Process documentation, quality checks', f.id, 'approved', 3, NULL, '2026-11-16 08:00:00+00', '2026-11-17 02:00:00+00', '2026-11-16 07:30:00+00', '2026-11-17 02:00:00+00'
FROM placements p JOIN files f ON f.slug = 'm2-file-war-week2' WHERE p.slug = 'm2-current-placement';

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, supporting_file_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-war-week3', p.id, 5, '2026-11-16', '2026-11-22', 'Prepared test cases for the inventory module and recorded the observed issues.', 'Test case design, defect reporting', f.id, 'submitted', NULL, NULL, '2026-11-23 08:00:00+00', NULL, '2026-11-23 07:30:00+00', '2026-11-23 08:00:00+00'
FROM placements p JOIN files f ON f.slug = 'm2-file-war-week3' WHERE p.slug = 'm2-current-placement';

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, supporting_file_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-war-week4', p.id, 5, '2026-11-23', '2026-11-29', 'Assisted the help desk and reviewed the weekly ticket log.', 'Help desk support, written communication', f.id, 'needs_revision', 3, 'Add the missing accomplishment for Thursday and upload the signed copy.', '2026-11-30 08:00:00+00', '2026-12-01 02:00:00+00', '2026-11-30 07:30:00+00', '2026-12-01 02:00:00+00'
FROM placements p JOIN files f ON f.slug = 'm2-file-war-week4' WHERE p.slug = 'm2-current-placement';

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, status, submitted_at, created_at, updated_at)
SELECT 'm2-war-week5-draft', p.id, 5, '2026-11-30', '2026-12-06', 'Draft summary for the help desk rotation.', 'Ticket triage', 'draft', NULL, '2026-12-07 01:00:00+00', '2026-12-07 01:00:00+00'
FROM placements p WHERE p.slug = 'm2-current-placement';

INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, review_feedback, reviewed_by_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-sub-acceptance', curr.id, r.id, 5, 'approved', NULL, 3, '2026-11-05 02:00:00+00', '2026-11-10 02:00:00+00', '2026-11-05 02:00:00+00', '2026-11-10 02:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'company-acceptance-form' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, review_feedback, reviewed_by_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-sub-moa', curr.id, r.id, 5, 'approved', NULL, 3, '2026-11-05 02:10:00+00', '2026-11-10 02:10:00+00', '2026-11-05 02:10:00+00', '2026-11-10 02:10:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'moa' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, review_feedback, reviewed_by_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-sub-scr', curr.id, r.id, 5, 'needs_revision', 'The parent or guardian signature on page 2 is missing. Upload the signed copy.', 3, '2026-11-11 03:00:00+00', '2026-11-12 02:00:00+00', '2026-11-11 03:00:00+00', '2026-11-12 02:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'scr' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, submitted_at, created_at, updated_at)
SELECT 'm2-sub-endorsement', curr.id, r.id, 5, 'pending_submission', NULL, '2026-11-20 04:00:00+00', '2026-11-20 04:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'endorsement-letter' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, submitted_at, created_at, updated_at)
SELECT 'm2-sub-war', curr.id, r.id, 5, 'submitted', '2026-12-16 05:00:00+00', '2026-12-16 05:00:00+00', '2026-12-16 05:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'weekly-accomplishment-report' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, submitted_at, created_at, updated_at)
SELECT 'm2-sub-demo10-moa', curr.id, r.id, 5, 'under_review', '2026-12-12 02:00:00+00', '2026-12-12 02:00:00+00', '2026-12-12 02:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'demo10-requirement-1' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, review_feedback, reviewed_by_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT 'm2-sub-demo10-endorsement', curr.id, r.id, 5, 'rejected', 'The uploaded letter does not name the host supervisor.', 3, '2026-12-08 02:00:00+00', '2026-12-09 02:00:00+00', '2026-12-08 02:00:00+00', '2026-12-09 02:00:00+00'
FROM placements curr JOIN requirements r ON r.slug = 'demo10-requirement-3' WHERE curr.slug = 'm2-current-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, submitted_at, created_at, updated_at)
SELECT 'm2-sub-prior-certificate', prior.id, r.id, 5, 'approved', '2026-07-14 03:00:00+00', '2026-07-14 02:00:00+00', '2026-07-16 02:00:00+00'
FROM placements prior JOIN requirements r ON r.slug = 'certificate-of-completion' WHERE prior.slug = 'm2-prior-placement';
INSERT INTO document_submissions (slug, placement_id, requirement_id, student_id, status, submitted_at, created_at, updated_at)
SELECT 'm2-sub-prior-narrative', prior.id, r.id, 5, 'approved', '2026-07-13 03:00:00+00', '2026-07-13 02:00:00+00', '2026-07-15 02:00:00+00'
FROM placements prior JOIN requirements r ON r.slug = 'narrative-report' WHERE prior.slug = 'm2-prior-placement';

INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-acceptance-1', s.id, 1, f.id, 5, 'Signed company acceptance form.', true, '2026-11-05 02:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-acceptance-v1' WHERE s.slug = 'm2-sub-acceptance';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-moa-1', s.id, 1, f.id, 5, 'Signed MOA with school and company signatures.', true, '2026-11-05 02:10:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-moa-v1' WHERE s.slug = 'm2-sub-moa';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-scr-1', s.id, 1, f.id, 5, 'Statement of Co-Responsibility, first upload.', true, '2026-11-11 03:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-scr-v1' WHERE s.slug = 'm2-sub-scr';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-endorsement-1', s.id, 1, f.id, 5, 'Draft saved. Not submitted yet.', true, '2026-11-20 04:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-endorsement-draft' WHERE s.slug = 'm2-sub-endorsement';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-war-1', s.id, 1, f.id, 5, 'Compiled weekly report.', true, '2026-12-16 05:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-war-requirement' WHERE s.slug = 'm2-sub-war';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-demo10-moa-1', s.id, 1, f.id, 5, 'Submitted for adviser review.', true, '2026-12-12 02:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-demo10-moa-under-review' WHERE s.slug = 'm2-sub-demo10-moa';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-demo10-endorsement-1', s.id, 1, f.id, 5, 'Endorsement letter upload.', true, '2026-12-08 02:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-demo10-endorsement-rejected' WHERE s.slug = 'm2-sub-demo10-endorsement';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-prior-cert-1', s.id, 1, f.id, 5, 'Company-issued certificate of completion.', true, '2026-07-14 03:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-certificate' WHERE s.slug = 'm2-sub-prior-certificate';
INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT 'm2-ver-prior-narrative-1', s.id, 1, f.id, 5, 'Narrative report for the prior placement.', true, '2026-07-13 03:00:00+00'
FROM document_submissions s JOIN files f ON f.slug = 'm2-file-narrative' WHERE s.slug = 'm2-sub-prior-narrative';

UPDATE document_submissions s
SET approved_version_id = v.id
FROM document_submission_versions v
WHERE v.submission_id = s.id AND s.slug IN ('m2-sub-acceptance','m2-sub-moa','m2-sub-prior-certificate','m2-sub-prior-narrative');

INSERT INTO announcements (slug, author_id, title, body, scope_type, term_id, program_id, year_level, section_id, publish_at, expires_at, status, created_at, updated_at)
VALUES
  ('m2-ann-active-school', 1, 'OJT completion requirements briefing on January 8, 2027',
   'The OJT office will walk through the final requirements, the Performance Evaluation Form and the Narrative Report. Read the attached checklist before the session and bring your questions about approved hours.',
   'system_wide', NULL, NULL, NULL, NULL, '2026-12-15 01:00:00+00', '2027-01-20 01:00:00+00', 'published', '2026-12-15 01:00:00+00', '2026-12-15 01:00:00+00'),
  ('m2-ann-active-adviser', 3, 'Submit your corrected SCR before the end of the week',
   'Your Statement of Co-Responsibility needs the parent or guardian signature on page 2. Upload the corrected copy from Requirements and submit the revision. Your approved acceptance form and MOA remain valid.',
   'section', 1, 11, 4, 6, '2026-12-18 02:00:00+00', NULL, 'published', '2026-12-18 02:00:00+00', '2026-12-18 02:00:00+00'),
  ('m2-ann-active-program', 1, 'BSIS internship portfolio workshop on January 12, 2027',
   'The BSIS program will hold a portfolio workshop at the computer laboratory. Bring your approved weekly reports and your current time record summary.',
   'program', 1, 11, NULL, NULL, '2026-12-17 01:00:00+00', NULL, 'published', '2026-12-17 01:00:00+00', '2026-12-17 01:00:00+00'),
  ('m2-ann-scheduled', 1, 'Scheduled notice that must stay hidden until January',
   'This notice is scheduled for publication in January. It must not appear in the active feed before its publication time.',
   'system_wide', NULL, NULL, NULL, NULL, '2027-01-05 01:00:00+00', NULL, 'published', '2026-12-18 01:00:00+00', '2026-12-18 01:00:00+00'),
  ('m2-ann-expired', 1, 'November time record validation window',
   'The November time record validation window closed on December 1. Use OJT records to review the approved minutes.',
   'term', 1, NULL, NULL, NULL, '2026-11-01 01:00:00+00', '2026-12-01 01:00:00+00', 'published', '2026-11-01 01:00:00+00', '2026-11-01 01:00:00+00'),
  ('m2-ann-archived', 3, 'Old section reminder about the first weekly report',
   'This archived reminder covered the first weekly report. It stays available in the archive for reference.',
   'section', 1, 11, 4, 6, '2026-10-01 01:00:00+00', NULL, 'archived', '2026-10-01 01:00:00+00', '2026-11-15 01:00:00+00');

UPDATE announcements SET archived_at = '2026-11-15 01:00:00+00', archived_by_id = 3, archive_reason = 'Superseded by the new weekly report schedule.' WHERE slug = 'm2-ann-archived';

INSERT INTO announcement_files (announcement_id, file_id)
SELECT a.id, f.id FROM announcements a JOIN files f ON f.slug = 'm2-file-ann-orientation' WHERE a.slug = 'm2-ann-active-school';
INSERT INTO announcement_files (announcement_id, file_id)
SELECT a.id, f.id FROM announcements a JOIN files f ON f.slug = 'm2-file-ann-scr-checklist' WHERE a.slug = 'm2-ann-active-adviser';

INSERT INTO policy_acceptances (user_id, terms_policy_id, privacy_policy_id, accepted_at, created_at)
SELECT 6, 1, 2, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM policy_acceptances WHERE user_id = 6);
UPDATE users SET terms_policy_id = 1 WHERE id = 6;

COMMIT;
