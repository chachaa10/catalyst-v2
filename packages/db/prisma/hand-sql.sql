-- Hand-written PostgreSQL objects carried over from the legacy migration chain (ADR 0001).
-- Applied after Prisma 8 migrations on a fresh database.

CREATE INDEX IF NOT EXISTS graduate_expiry ON public.enrollments USING btree (graduation_date, student_id) WHERE (status = 'graduated'::"EnrollmentStatus");
CREATE INDEX IF NOT EXISTS no_overlap_approved ON public.time_records USING gist (student_id, tstzrange(time_in, time_out)) WHERE (status = 'approved'::"TimeRecordStatus");
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_adviser_assignment ON public.adviser_assignments USING btree (adviser_id, term_id, program_id, year_level, section_id) NULLS NOT DISTINCT WHERE (status = 'active'::"AdviserAssignmentStatus");
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_representatives_active_authorized_company_120 ON public.company_representatives USING btree (company_id) WHERE ((status = 'active'::"RepresentativeStatus") AND (is_authorized_representative = true) AND (user_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_representatives_active_authorized_user_120 ON public.company_representatives USING btree (user_id) WHERE ((status = 'active'::"RepresentativeStatus") AND (is_authorized_representative = true) AND (user_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_current_requirement ON public.requirements USING btree (name, scope_term_id, scope_program_id, scope_year_level, scope_section_id, stage) NULLS NOT DISTINCT WHERE (is_current AND (status = 'active'::"RequirementStatus"));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_admin ON public.users USING btree (institution_id, role) WHERE ((role = 'admin'::"UserRole") AND (status = 'active'::"UserStatus"));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_program_adviser ON public.adviser_assignments USING btree (term_id, program_id) WHERE ((status = 'active'::"AdviserAssignmentStatus") AND (program_id IS NOT NULL) AND (section_id IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_term ON public.academic_terms USING btree (institution_id) WHERE (status = 'active'::"TermStatus");
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_live_offer ON public.offers USING btree (application_id) WHERE (status = 'pending'::"OfferStatus");
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_ongoing_application ON public.applications USING btree (student_id, posting_id) WHERE (status = ANY (ARRAY['submitted'::"ApplicationStatus", 'under_review'::"ApplicationStatus", 'shortlisted'::"ApplicationStatus", 'offered'::"ApplicationStatus", 'offer_declined'::"ApplicationStatus", 'expired'::"ApplicationStatus"]));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_ongoing_external ON public.external_placement_requests USING btree (student_id) WHERE (status = ANY (ARRAY['draft'::"ExternalPlacementStatus", 'submitted'::"ExternalPlacementStatus", 'under_review'::"ExternalPlacementStatus", 'needs_revision'::"ExternalPlacementStatus", 'approved'::"ExternalPlacementStatus"]));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_ongoing_placement ON public.placements USING btree (student_id) WHERE (status = ANY (ARRAY['pending_requirements'::"PlacementStatus", 'pending_deployment'::"PlacementStatus", 'active'::"PlacementStatus", 'inactive'::"PlacementStatus", 'pending_completion_review'::"PlacementStatus"]));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_pending_offer_per_application ON public.offers USING btree (application_id) WHERE (status = 'pending'::"OfferStatus");
CREATE UNIQUE INDEX IF NOT EXISTS uq_open_interview_reschedule ON public.interview_reschedule_requests USING btree (interview_id) WHERE (status = ANY (ARRAY['pending'::"InterviewRescheduleStatus", 'alternative_proposed'::"InterviewRescheduleStatus"]));

DO $$ BEGIN ALTER TABLE time_records ADD CONSTRAINT no_overlap_approved EXCLUDE USING gist (student_id WITH =, tstzrange(time_in, time_out) WITH &&) WHERE ((status = 'approved'::"TimeRecordStatus")); EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE "application_drafts" ADD CONSTRAINT "application_drafts_step_check" CHECK ("step" BETWEEN 1 AND 3); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "interview_rounds" ADD CONSTRAINT "interview_rounds_duration_check" CHECK ("duration_minutes" BETWEEN 5 AND 480); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION require_unpublished_posting_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM postings
    WHERE id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.posting_id END,
                 CASE WHEN TG_OP <> 'DELETE' THEN NEW.posting_id END)
      AND (published_at IS NOT NULL OR status IN ('published', 'closed'))
  ) THEN
    RAISE EXCEPTION 'Published workplace assignments and targets are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posting_branches_freeze_after_publication ON posting_branches;
CREATE TRIGGER posting_branches_freeze_after_publication
BEFORE INSERT OR DELETE OR UPDATE OF posting_id, company_id, location_id, target
ON posting_branches FOR EACH ROW EXECUTE FUNCTION require_unpublished_posting_branch();

CREATE OR REPLACE FUNCTION reject_audit_rewrite() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit events cannot be rewritten' USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS audit_history_no_update ON audit_logs;
CREATE TRIGGER audit_history_no_update
BEFORE UPDATE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION reject_audit_rewrite();

CREATE OR REPLACE FUNCTION protect_completed_academics() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_id bigint;
  closed boolean;
BEGIN
  IF TG_TABLE_NAME = 'placements' THEN
    IF OLD.status = 'completed' THEN
      RAISE EXCEPTION 'Completed placement is read-only';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND (to_jsonb(OLD)->TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(NEW)->TG_ARGV[0]) THEN
    IF TG_TABLE_NAME = 'weekly_report_versions' THEN
      SELECT placement_id INTO target_id FROM weekly_reports WHERE id = OLD.report_id;
    ELSIF TG_TABLE_NAME = 'document_submission_versions' THEN
      SELECT placement_id INTO target_id FROM document_submissions WHERE id = OLD.submission_id;
    ELSE
      target_id := OLD.placement_id;
    END IF;
    SELECT status = 'completed' INTO closed FROM placements WHERE id = target_id FOR UPDATE;
    IF closed THEN RAISE EXCEPTION 'Completed placement is read-only'; END IF;
  END IF;
  IF TG_TABLE_NAME = 'weekly_report_versions' THEN
    SELECT placement_id INTO target_id FROM weekly_reports WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.report_id ELSE NEW.report_id END;
  ELSIF TG_TABLE_NAME = 'document_submission_versions' THEN
    SELECT placement_id INTO target_id FROM document_submissions WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.submission_id ELSE NEW.submission_id END;
  ELSE
    target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.placement_id ELSE NEW.placement_id END;
  END IF;
  SELECT status = 'completed' INTO closed FROM placements WHERE id = target_id FOR UPDATE;
  IF closed THEN
    RAISE EXCEPTION 'Completed placement is read-only';
  END IF;
  IF TG_TABLE_NAME = 'placement_ledgers' THEN
    UPDATE placements SET ledger_approved_at = NULL WHERE id = target_id AND ledger_approved_at IS NOT NULL;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_completion ON placements;
CREATE TRIGGER protect_completion BEFORE UPDATE OR DELETE ON placements FOR EACH ROW EXECUTE FUNCTION protect_completed_academics();
DO $$
DECLARE item text;
BEGIN
  FOREACH item IN ARRAY ARRAY['weekly_reports','time_records','placement_ledgers','placement_holds','overtime_authorizations','document_submissions','certificate_receipts','pef_events','narrative_reviews','narrative_drafts','placement_change_requests','placement_moa_coverages','placement_moa_proposals','daily_journals']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS protect_academics ON %I', item);
    EXECUTE format('CREATE TRIGGER protect_academics BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION protect_completed_academics(''placement_id'')',item);
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS protect_war_versions ON weekly_report_versions;
CREATE TRIGGER protect_war_versions BEFORE INSERT OR UPDATE OR DELETE ON weekly_report_versions FOR EACH ROW EXECUTE FUNCTION protect_completed_academics('report_id');
DROP TRIGGER IF EXISTS protect_submission_versions ON document_submission_versions;
CREATE TRIGGER protect_submission_versions BEFORE INSERT OR UPDATE OR DELETE ON document_submission_versions FOR EACH ROW EXECUTE FUNCTION protect_completed_academics('submission_id');

-- ============================================================================
-- CATALYST — PostgreSQL VIEW definitions (canonical)
-- Read-only derived views over the finalized schema in catalyst.dbml.
-- Apply to live Neon:  psql <connection> -v ON_ERROR_STOP=1 -f views.sql
-- Views are NOT tables: they do not appear in catalyst.dbml / catalyst-from-db.dbml
-- (same category as the DBML-header partial indexes). Authorization stays
-- server-side — views are queried only after scoped RBAC checks in the app;
-- never expose internal ids/slugs beyond what the caller may already see.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Operational queues
-- ----------------------------------------------------------------------------

-- purpose: Companies awaiting Company Manager verification (oldest first).
-- sources: companies, users, company_documents, company_representatives
CREATE OR REPLACE VIEW vw_company_verification_queue AS
SELECT
  c.id,
  c.slug,
  c.registered_name,
  c.industry,
  c.source,
  c.status,
  c.status_reason,
  u_sub.name AS submitted_by_name,
  u_emp.name AS employer_user_name,
  (SELECT count(*) FROM company_documents cd WHERE cd.company_id = c.id) AS document_count,
  (SELECT count(*) FROM company_representatives cr
    WHERE cr.company_id = c.id AND cr.status = 'active') AS active_representative_count,
  c.created_at,
  c.updated_at
FROM companies c
LEFT JOIN users u_sub ON u_sub.id = c.submitted_by_id
LEFT JOIN users u_emp ON u_emp.id = c.employer_user_id
WHERE c.status = 'pending_verification'
  AND c.merged_into_id IS NULL
ORDER BY c.created_at ASC;

COMMENT ON VIEW vw_company_verification_queue IS
  'Companies awaiting Company Manager verification (oldest first), with submitter/employer names and document counts. Merged duplicate companies (merged_into_id set) are excluded.';

-- purpose: Postings awaiting Company Manager review (initial review or revision).
-- sources: postings, companies, users
CREATE OR REPLACE VIEW vw_posting_review_queue AS
SELECT
  p.id,
  p.slug,
  c.registered_name AS company_name,
  p.position_title,
  p.status,
  p.work_arrangement,
  p.available_slots,
  p.deadline,
  p.expected_start_date,
  u_cr.name AS created_by_name,
  u_rev.name AS reviewer_name,
  p.review_reason,
  p.created_at,
  p.updated_at
FROM postings p
JOIN companies c ON c.id = p.company_id
JOIN users u_cr ON u_cr.id = p.created_by_id
LEFT JOIN users u_rev ON u_rev.id = p.reviewer_id
WHERE p.status IN ('pending_review', 'needs_revision')
ORDER BY p.created_at ASC;

COMMENT ON VIEW vw_posting_review_queue IS
  'Postings awaiting Company Manager action (pending_review or needs_revision), oldest first.';

-- purpose: Document submissions awaiting adviser review, incl. needs_revision follow-ups.
-- sources: document_submissions, users, student_profiles, placements, companies, requirements, document_submission_versions
CREATE OR REPLACE VIEW vw_document_review_queue AS
SELECT
  ds.id,
  ds.slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  pl.position_title AS placement_position,
  r.name AS requirement_name,
  r.stage,
  r.frequency,
  r.is_required,
  ds.status,
  ds.submitted_at,
  ds.reviewed_at,
  ds.review_feedback,
  (SELECT max(v.version_no) FROM document_submission_versions v
    WHERE v.submission_id = ds.id) AS current_version_no,
  (SELECT count(*) FROM document_submission_versions v
    WHERE v.submission_id = ds.id) AS version_count,
  ds.due_date
FROM document_submissions ds
JOIN users u_st ON u_st.id = ds.student_id
LEFT JOIN student_profiles sp ON sp.user_id = ds.student_id
JOIN placements pl ON pl.id = ds.placement_id
JOIN companies c ON c.id = pl.company_id
JOIN requirements r ON r.id = ds.requirement_id
WHERE ds.status IN ('submitted', 'under_review', 'needs_revision')
ORDER BY ds.submitted_at ASC NULLS LAST, ds.created_at ASC;

COMMENT ON VIEW vw_document_review_queue IS
  'Document submissions awaiting adviser review (submitted/under_review/needs_revision), oldest submission first.';

-- purpose: Open communication threads with activity counters, most recently active first.
-- sources: communication_threads, users, thread_participants, thread_messages
CREATE OR REPLACE VIEW vw_thread_inbox AS
SELECT
  t.id,
  t.slug,
  t.title,
  t.subject_type,
  t.subject_id,
  t.subject_slug,
  t.status,
  u_cr.name AS created_by_name,
  (SELECT count(*) FROM thread_participants tp WHERE tp.thread_id = t.id) AS participant_count,
  (SELECT count(*) FROM thread_messages tm WHERE tm.thread_id = t.id) AS message_count,
  (SELECT max(tm.created_at) FROM thread_messages tm WHERE tm.thread_id = t.id) AS last_message_at,
  t.created_at,
  t.updated_at
FROM communication_threads t
JOIN users u_cr ON u_cr.id = t.created_by_id
WHERE t.status = 'open'
ORDER BY last_message_at DESC NULLS LAST;

COMMENT ON VIEW vw_thread_inbox IS
  'Open communication threads with participant/message counts and last activity. Per-user unread counts are computed from thread_participants.last_read_at in the app.';

-- purpose: Email jobs due for the dispatch worker right now (backoff elapsed, no live lease).
-- sources: jobs, notifications, users
CREATE OR REPLACE VIEW vw_email_due_notifications AS
SELECT
  j.id AS job_id,
  j.idempotency_key,
  n.id AS notification_id,
  n.slug,
  u.name AS recipient_name,
  u.email AS recipient_email,
  n.notification_type,
  n.title,
  n.subject_type,
  n.subject_slug,
  j.status AS email_status,
  j.attempts AS email_attempts,
  j.next_attempt_at AS email_next_attempt_at,
  j.lease_expires_at AS email_lease_expires_at,
  j.last_error AS last_email_error,
  j.created_at
FROM jobs j
JOIN notifications n ON n.id = j.subject_id
JOIN users u ON u.id = n.recipient_id
WHERE j.job_type = 'email_notification'
  AND j.subject_type = 'notification'
  AND j.status IN ('pending', 'retry', 'processing')
  AND (j.next_attempt_at IS NULL OR j.next_attempt_at <= now())
  AND (j.lease_expires_at IS NULL OR j.lease_expires_at < now())
ORDER BY j.next_attempt_at ASC NULLS FIRST, j.created_at ASC;

COMMENT ON VIEW vw_email_due_notifications IS
  'Email jobs due for dispatch now: pending/retry (or processing with an expired lease), backoff elapsed, no unexpired worker lease. The worker additionally caps attempts (system_settings worker.max_attempts) and claims jobs by setting lease_expires_at.';

-- ----------------------------------------------------------------------------
-- Student discovery
-- ----------------------------------------------------------------------------

-- purpose: Published postings with derived slot availability (slots - ongoing placements).
-- sources: postings, companies, placements, offers, applications
CREATE OR REPLACE VIEW vw_posting_availability AS
SELECT
  p.id,
  p.slug,
  c.registered_name AS company_name,
  p.position_title,
  p.location,
  p.work_arrangement,
  p.available_slots AS slots_total,
  p.deadline,
  p.expected_start_date,
  p.published_at,
  p.eligible_all_programs,
  COALESCE(cc.confirmed_count, 0) AS confirmed_count,
  COALESCE(lo.live_offer_count, 0) AS live_offer_count,
  p.available_slots - COALESCE(cc.confirmed_count, 0) AS remaining_slots,
  COALESCE(ac.application_count, 0) AS application_count
FROM postings p
JOIN companies c ON c.id = p.company_id
LEFT JOIN (
  SELECT posting_id, count(*)::int AS confirmed_count
  FROM placements
  WHERE posting_id IS NOT NULL
    AND status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review')
  GROUP BY posting_id
) cc ON cc.posting_id = p.id
LEFT JOIN (
  SELECT a.posting_id, count(*)::int AS live_offer_count
  FROM offers o
  JOIN applications a ON a.id = o.application_id
  WHERE o.status = 'pending'
    AND (o.expires_at IS NULL OR o.expires_at > now())
  GROUP BY a.posting_id
) lo ON lo.posting_id = p.id
LEFT JOIN (
  SELECT posting_id, count(*)::int AS application_count
  FROM applications
  WHERE status IN ('submitted', 'under_review', 'shortlisted', 'offered', 'offer_declined', 'expired')
  GROUP BY posting_id
) ac ON ac.posting_id = p.id
WHERE p.status = 'published'
  AND p.archived_at IS NULL
ORDER BY p.deadline ASC;

COMMENT ON VIEW vw_posting_availability IS
  'Published postings with derived availability: remaining_slots = available_slots - ongoing placements. Pending offers reserve nothing; capacity is enforced transactionally on accept.';

-- ----------------------------------------------------------------------------
-- Dashboards & roster
-- ----------------------------------------------------------------------------

-- purpose: Per-placement requirement compliance matrix ('missing' when no submission row exists yet).
-- sources: placements, users, student_profiles, companies, requirements, document_submissions
CREATE OR REPLACE VIEW vw_placement_compliance AS
SELECT
  pl.id AS placement_id,
  pl.slug AS placement_slug,
  pl.status AS placement_status,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  pl.position_title,
  r.id AS requirement_id,
  r.name AS requirement_name,
  r.stage,
  r.frequency,
  r.is_required,
  r.deadline AS requirement_deadline,
  ds.id AS submission_id,
  ds.slug AS submission_slug,
  COALESCE(ds.status::text, 'missing') AS submission_status,
  ds.submitted_at,
  ds.reviewed_at,
  ds.review_feedback,
  ds.due_date AS submission_due_date,
  COALESCE(ds.due_date, r.deadline) AS effective_deadline
FROM placements pl
JOIN users u_st ON u_st.id = pl.student_id
LEFT JOIN student_profiles sp ON sp.user_id = pl.student_id
JOIN companies c ON c.id = pl.company_id
CROSS JOIN requirements r
LEFT JOIN document_submissions ds
  ON ds.placement_id = pl.id AND ds.requirement_id = r.id
WHERE r.is_current
  AND r.status = 'active'
ORDER BY u_st.name ASC, r.stage ASC, r.name ASC;

COMMENT ON VIEW vw_placement_compliance IS
  'Compliance matrix: every placement x every current active requirement, with submission status or ''missing''. Requirement scope resolution (term/program/year/section NULL-matching) is applied app-side; this view intentionally does not filter by scope. effective_deadline = the submission due_date snapshot when set, falling back to the requirement deadline.';

-- purpose: Official hours per placement = approved carry-over + approved time records (derived, never stored).
-- sources: placements, users, student_profiles, companies, time_records, weekly_reports
CREATE OR REPLACE VIEW vw_placement_hours_summary AS
SELECT
  pl.id AS placement_id,
  pl.slug AS placement_slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  pl.position_title,
  pl.status AS placement_status,
  pl.required_hours_snapshot,
  pl.carry_over_minutes,
  COALESCE(tr.approved_minutes, 0) AS approved_time_minutes,
  pl.carry_over_minutes + COALESCE(tr.approved_minutes, 0) AS official_minutes,
  COALESCE(tr.under_review_minutes, 0) AS under_review_minutes,
  COALESCE(tr.approved_records, 0) AS approved_record_count,
  tr.first_work_date,
  tr.last_work_date,
  COALESCE(wr.approved_reports, 0) AS approved_weekly_reports
FROM placements pl
JOIN users u_st ON u_st.id = pl.student_id
LEFT JOIN student_profiles sp ON sp.user_id = pl.student_id
JOIN companies c ON c.id = pl.company_id
LEFT JOIN (
  SELECT
    placement_id,
    sum(rendered_minutes) FILTER (WHERE status = 'approved') AS approved_minutes,
    sum(rendered_minutes) FILTER (
      WHERE status IN ('submitted', 'needs_revision')) AS under_review_minutes,
    count(*) FILTER (WHERE status = 'approved') AS approved_records,
    min(work_date) FILTER (WHERE status = 'approved') AS first_work_date,
    max(work_date) FILTER (WHERE status = 'approved') AS last_work_date
  FROM time_records
  GROUP BY placement_id
) tr ON tr.placement_id = pl.id
LEFT JOIN (
  SELECT placement_id, count(*)::int AS approved_reports
  FROM weekly_reports
  WHERE status = 'approved'
  GROUP BY placement_id
) wr ON wr.placement_id = pl.id
ORDER BY u_st.name ASC;

COMMENT ON VIEW vw_placement_hours_summary IS
  'Official minutes per placement: carry_over_minutes + sum(rendered_minutes) of approved time_records only. Under-review minutes and approved weekly-report counts shown for adviser monitoring.';

-- purpose: All ongoing placements (the four statuses guarded by uq_one_ongoing_placement) with people/program context.
-- sources: placements, users, student_profiles, programs, sections, companies
CREATE OR REPLACE VIEW vw_current_placement_roster AS
SELECT
  pl.id,
  pl.slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  pr.abbreviation AS program_abbreviation,
  pr.name AS program_name,
  s.generated_name AS section_name,
  c.registered_name AS company_name,
  pl.position_title,
  pl.source,
  pl.status,
  pl.work_arrangement,
  pl.schedule,
  u_adv.name AS adviser_name,
  pl.official_start_date,
  pl.official_completion_date,
  pl.required_hours_snapshot,
  pl.confirmed_at,
  pl.supervisor_name,
  pl.supervisor_contact
FROM placements pl
JOIN users u_st ON u_st.id = pl.student_id
LEFT JOIN student_profiles sp ON sp.user_id = pl.student_id
JOIN programs pr ON pr.id = pl.program_id
LEFT JOIN sections s ON s.id = pl.section_id
JOIN companies c ON c.id = pl.company_id
LEFT JOIN users u_adv ON u_adv.id = pl.adviser_id
WHERE pl.status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review')
ORDER BY u_st.name ASC;

COMMENT ON VIEW vw_current_placement_roster IS
  'Ongoing placements (pending_requirements/pending_deployment/active/inactive/pending_completion_review) with student, program, section, company, and accountable adviser.';

-- purpose: Students currently in scope of each active adviser assignment (scope union, deduplicated).
-- sources: adviser_assignments, users, academic_terms, enrollments, student_profiles, programs, sections
CREATE OR REPLACE VIEW vw_adviser_advisees AS
SELECT DISTINCT
  aa.adviser_id,
  u_adv.name AS adviser_name,
  aa.term_id,
  t.academic_year,
  t.semester,
  e.student_id,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  pr.abbreviation AS program_abbreviation,
  e.year_level,
  s.generated_name AS section_name,
  e.status AS enrollment_status
FROM adviser_assignments aa
JOIN users u_adv ON u_adv.id = aa.adviser_id
JOIN academic_terms t ON t.id = aa.term_id
JOIN enrollments e
  ON e.term_id = aa.term_id
  AND e.status = 'enrolled'
  AND (aa.program_id IS NULL OR e.program_id = aa.program_id)
  AND (aa.year_level IS NULL OR e.year_level = aa.year_level)
  AND (aa.section_id IS NULL OR e.section_id = aa.section_id)
JOIN users u_st ON u_st.id = e.student_id
LEFT JOIN student_profiles sp ON sp.user_id = e.student_id
JOIN programs pr ON pr.id = e.program_id
LEFT JOIN sections s ON s.id = e.section_id
WHERE aa.status = 'active'
ORDER BY u_adv.name ASC, u_st.name ASC;

COMMENT ON VIEW vw_adviser_advisees IS
  'Current advisees per adviser: union of active scope rows (NULL program/year/section = wide scope) matched against enrolled students of the term, deduplicated.';

-- ============================================================================
-- CROSS-SYSTEM COVERAGE PASS (identity/admin, academics, claims, external
-- placements, hours review, complaints, privacy, pipeline, overdue)
-- ============================================================================

-- purpose: Admin user roster (not archived) with role/status/security flags; PII-minimized (no identity documents fields, no credential data).
-- sources: users
CREATE OR REPLACE VIEW vw_user_admin_roster AS
SELECT
  u.id,
  u.slug,
  u.name,
  u.email,
  u.email_verified,
  u.role,
  u.status,
  u.banned,
  u.two_factor_enabled,
  u.must_change_password,
  u.created_at,
  u.updated_at
FROM users u
WHERE u.archived_at IS NULL
ORDER BY u.role ASC, u.name ASC;

COMMENT ON VIEW vw_user_admin_roster IS
  'Admin-only account roster: display name, email, role, status and security flags for every non-archived user. Deliberately excludes protected identity fields (birthday/gender/address/phone) and all credential material.';

-- purpose: Privacy requests awaiting handling (pending/under_review), oldest first.
-- sources: privacy_requests, users
CREATE OR REPLACE VIEW vw_privacy_requests_queue AS
SELECT
  pr.id,
  pr.slug,
  u_req.name AS requester_name,
  u_req.email AS requester_email,
  pr.request_type,
  pr.description,
  pr.status,
  u_han.name AS handler_name,
  pr.decision_reason,
  pr.decided_at,
  pr.created_at,
  pr.updated_at
FROM privacy_requests pr
JOIN users u_req ON u_req.id = pr.requester_id
LEFT JOIN users u_han ON u_han.id = pr.handler_id
WHERE pr.status IN ('pending', 'under_review')
ORDER BY pr.created_at ASC;

COMMENT ON VIEW vw_privacy_requests_queue IS
  'Data-privacy requests (access/correction/objection/erasure/portability/withdrawal) awaiting a handler. Admin/privacy-personnel only — descriptions can be sensitive.';

-- purpose: Enrolled-student headcount per term x program x year x section (NULL section = unsectioned bucket).
-- sources: enrollments, academic_terms, programs, sections
CREATE OR REPLACE VIEW vw_program_enrollment_summary AS
SELECT
  t.id AS term_id,
  t.academic_year,
  t.semester,
  pr.id AS program_id,
  pr.abbreviation AS program_abbreviation,
  e.year_level,
  s.id AS section_id,
  s.generated_name AS section_name,
  count(*)::int AS enrolled_students
FROM enrollments e
JOIN academic_terms t ON t.id = e.term_id
JOIN programs pr ON pr.id = e.program_id
LEFT JOIN sections s ON s.id = e.section_id
WHERE e.status = 'enrolled'
GROUP BY t.id, t.academic_year, t.semester, pr.id, pr.abbreviation,
         e.year_level, s.id, s.generated_name
ORDER BY t.academic_year DESC, t.semester ASC, pr.abbreviation ASC,
         e.year_level ASC, s.generated_name ASC NULLS FIRST;

COMMENT ON VIEW vw_program_enrollment_summary IS
  'Current enrolled headcount per term/program/year-level/section. Rows with NULL section_name are enrolled-but-unsectioned students needing placement into a section.';

-- purpose: Public-safe directory of verified companies for student discovery (protected fields excluded).
-- sources: companies
CREATE OR REPLACE VIEW vw_verified_company_directory AS
SELECT
  c.id,
  c.slug,
  c.registered_name,
  c.industry,
  c.description,
  c.address,
  c.website,
  c.contact_email,
  c.contact_phone,
  c.verified_at
FROM companies c
WHERE c.status = 'verified'
  AND c.archived_at IS NULL
  AND c.merged_into_id IS NULL
ORDER BY c.registered_name ASC;

COMMENT ON VIEW vw_verified_company_directory IS
  'Student-facing directory of verified, non-archived companies. Excludes registration_number (protected), employer/submitter user ids, internal review fields, and merged duplicate companies (merged_into_id set).';

-- purpose: Employer claims awaiting Company Manager decision (pending/needs_revision) with proof-of-authority file slug.
-- sources: employer_claims, companies, users, files
CREATE OR REPLACE VIEW vw_employer_claims_queue AS
SELECT
  ec.id,
  ec.slug,
  c.registered_name AS company_name,
  c.slug AS company_slug,
  u_cl.name AS claimant_name,
  u_cl.email AS claimant_email,
  f.slug AS proof_file_slug,
  ec.claim_reason,
  ec.status,
  u_rev.name AS reviewer_name,
  ec.review_reason,
  ec.decided_at,
  ec.created_at,
  ec.updated_at
FROM employer_claims ec
JOIN companies c ON c.id = ec.company_id
JOIN users u_cl ON u_cl.id = ec.claimant_id
JOIN files f ON f.id = ec.proof_file_id
LEFT JOIN users u_rev ON u_rev.id = ec.reviewer_id
WHERE ec.status IN ('pending', 'needs_revision')
ORDER BY ec.created_at ASC;

COMMENT ON VIEW vw_employer_claims_queue IS
  'Employer account-linking claims awaiting Company Manager review, with the proof-of-authority file slug for authorized download.';

-- purpose: Live offers expiring within 7 days (or already overdue), soonest expiry first.
-- sources: offers, applications, postings, companies, users
CREATE OR REPLACE VIEW vw_expiring_offers_queue AS
SELECT
  o.id,
  o.slug,
  p.slug AS posting_slug,
  p.position_title,
  c.registered_name AS company_name,
  u_st.name AS student_name,
  u_emp.name AS offered_by_name,
  o.status,
  o.expires_at,
  o.created_at,
  o.responded_at
FROM offers o
JOIN applications a ON a.id = o.application_id
JOIN postings p ON p.id = a.posting_id
JOIN companies c ON c.id = p.company_id
JOIN users u_st ON u_st.id = a.student_id
JOIN users u_emp ON u_emp.id = o.offered_by_id
WHERE o.status = 'pending'
  AND o.expires_at IS NOT NULL
  AND o.expires_at <= now() + interval '7 days'
ORDER BY o.expires_at ASC;

COMMENT ON VIEW vw_expiring_offers_queue IS
  'Pending offers expiring within 7 days or past expiry (expiry sweep still runs server-side; this is the monitoring worklist).';

-- purpose: Placements awaiting adviser deployment/completion approval, with requirement-approval progress.
-- sources: placements, users, student_profiles, companies, programs, requirements, document_submissions
CREATE OR REPLACE VIEW vw_placement_approval_queue AS
SELECT
  pl.id,
  pl.slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  pl.position_title,
  pr.abbreviation AS program_abbreviation,
  u_adv.name AS adviser_name,
  pl.source,
  pl.status,
  pl.confirmed_at,
  pl.official_start_date,
  pl.official_completion_date,
  (SELECT count(*) FROM requirements r WHERE r.is_current AND r.status = 'active') AS current_requirements,
  (SELECT count(DISTINCT ds.requirement_id) FROM document_submissions ds
    WHERE ds.placement_id = pl.id AND ds.status = 'approved') AS approved_requirements
FROM placements pl
JOIN users u_st ON u_st.id = pl.student_id
LEFT JOIN student_profiles sp ON sp.user_id = pl.student_id
JOIN companies c ON c.id = pl.company_id
JOIN programs pr ON pr.id = pl.program_id
LEFT JOIN users u_adv ON u_adv.id = pl.adviser_id
WHERE pl.status IN ('pending_deployment', 'pending_completion_review')
ORDER BY pl.confirmed_at ASC;

COMMENT ON VIEW vw_placement_approval_queue IS
  'Placements awaiting adviser deployment approval (pending_deployment) or completion approval (pending_completion_review), with approved vs total current requirements for the decision context.';

-- purpose: External placement requests awaiting adviser/manager review (submitted/under_review/needs_revision).
-- sources: external_placement_requests, users, student_profiles, companies
CREATE OR REPLACE VIEW vw_external_placement_review_queue AS
SELECT
  epr.id,
  epr.slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  c.slug AS company_slug,
  epr.position_title,
  epr.work_location,
  epr.expected_start_date,
  epr.expected_end_date,
  epr.status,
  epr.company_review_status,
  u_adv.name AS reviewed_by_adviser_name,
  u_mgr.name AS reviewed_by_manager_name,
  epr.submitted_at,
  epr.decided_at,
  epr.created_at
FROM external_placement_requests epr
JOIN users u_st ON u_st.id = epr.student_id
LEFT JOIN student_profiles sp ON sp.user_id = epr.student_id
JOIN companies c ON c.id = epr.company_id
LEFT JOIN users u_adv ON u_adv.id = epr.reviewed_by_adviser_id
LEFT JOIN users u_mgr ON u_mgr.id = epr.reviewed_by_manager_id
WHERE epr.status IN ('submitted', 'under_review', 'needs_revision')
ORDER BY epr.submitted_at ASC NULLS FIRST, epr.created_at ASC;

COMMENT ON VIEW vw_external_placement_review_queue IS
  'Student-found external placement requests in the adviser/company-manager review pipeline, with company-verification outcome.';

-- purpose: Time records awaiting adviser review (submitted/needs_revision) with rendered minutes.
-- sources: time_records, users, placements, companies
CREATE OR REPLACE VIEW vw_time_record_review_queue AS
SELECT
  tr.id,
  tr.slug,
  u_st.name AS student_name,
  c.registered_name AS company_name,
  pl.position_title AS placement_position,
  tr.work_date,
  tr.time_in,
  tr.time_out,
  tr.break_minutes,
  tr.rendered_minutes,
  (tr.journal_id IS NOT NULL) AS has_journal,
  tr.status,
  tr.review_reason,
  tr.submitted_at,
  u_rev.name AS reviewed_by_name
FROM time_records tr
JOIN users u_st ON u_st.id = tr.student_id
JOIN placements pl ON pl.id = tr.placement_id
JOIN companies c ON c.id = pl.company_id
LEFT JOIN users u_rev ON u_rev.id = tr.reviewed_by_id
WHERE tr.status IN ('submitted', 'needs_revision')
ORDER BY tr.submitted_at ASC NULLS FIRST, tr.work_date ASC;

COMMENT ON VIEW vw_time_record_review_queue IS
  'Attendance awaiting adviser review: submitted records and needs_revision follow-ups, oldest submission first. Approved-record overlap is enforced by the EXCLUDE constraint, not here.';

-- purpose: Requirements past deadline without approval on ongoing placements (derived from vw_placement_compliance).
-- sources: vw_placement_compliance
CREATE OR REPLACE VIEW vw_overdue_requirements AS
SELECT
  placement_id,
  placement_slug,
  placement_status,
  student_name,
  student_number,
  company_name,
  position_title,
  requirement_id,
  requirement_name,
  stage,
  frequency,
  is_required,
  requirement_deadline,
  submission_status,
  submitted_at,
  effective_deadline,
  submission_due_date
FROM vw_placement_compliance
WHERE effective_deadline IS NOT NULL
  AND effective_deadline < CURRENT_DATE
  AND submission_status <> 'approved'
  AND placement_status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review')
ORDER BY effective_deadline ASC, student_name ASC;

COMMENT ON VIEW vw_overdue_requirements IS
  'Overdue compliance on ongoing placements: effective deadline (submission due_date snapshot, falling back to the requirement deadline) passed and submission is not approved (missing/submitted/rejected/needs_revision). Depends on vw_placement_compliance.';

-- purpose: Per-posting application funnel (counts by status) plus offer outcomes.
-- sources: postings, companies, applications, offers
CREATE OR REPLACE VIEW vw_application_pipeline AS
SELECT
  p.id,
  p.slug,
  c.registered_name AS company_name,
  p.position_title,
  p.status AS posting_status,
  p.deadline,
  count(a.id)::int AS total_applications,
  count(a.id) FILTER (WHERE a.status = 'submitted')::int AS submitted_count,
  count(a.id) FILTER (WHERE a.status = 'under_review')::int AS under_review_count,
  count(a.id) FILTER (WHERE a.status = 'shortlisted')::int AS shortlisted_count,
  count(a.id) FILTER (WHERE a.status = 'offered')::int AS offered_count,
  count(a.id) FILTER (WHERE a.status = 'rejected')::int AS rejected_count,
  count(a.id) FILTER (WHERE a.status = 'withdrawn')::int AS withdrawn_count,
  count(a.id) FILTER (WHERE a.status = 'closed')::int AS closed_count,
  count(a.id) FILTER (WHERE a.status = 'expired')::int AS expired_count,
  count(o.id) FILTER (WHERE o.status = 'pending')::int AS offers_pending,
  count(o.id) FILTER (WHERE o.status = 'accepted')::int AS offers_accepted,
  count(o.id) FILTER (WHERE o.status = 'declined')::int AS offers_declined
FROM postings p
JOIN companies c ON c.id = p.company_id
LEFT JOIN applications a ON a.posting_id = p.id
LEFT JOIN offers o ON o.application_id = a.id
WHERE p.archived_at IS NULL
GROUP BY p.id, p.slug, c.registered_name, p.position_title, p.status, p.deadline
ORDER BY p.deadline ASC;

COMMENT ON VIEW vw_application_pipeline IS
  'Application funnel per non-archived posting: counts per ApplicationStatus plus offer pending/accepted/declined outcomes. Application/offer statuses are kept distinct — offer outcomes never mirror onto applications.';

-- purpose: Company complaints awaiting Company Manager handling (submitted/under_investigation).
-- sources: company_complaints, companies, users, placements
CREATE OR REPLACE VIEW vw_complaints_queue AS
SELECT
  cc.id,
  cc.slug,
  c.registered_name AS company_name,
  c.slug AS company_slug,
  pl.slug AS placement_slug,
  u_co.name AS complainant_name,
  u_co.role AS complainant_role,
  cc.subject,
  cc.details,
  cc.status,
  u_asg.name AS assigned_manager_name,
  cc.resolution_reason,
  cc.resolved_at,
  cc.created_at,
  cc.updated_at
FROM company_complaints cc
JOIN companies c ON c.id = cc.company_id
LEFT JOIN placements pl ON pl.id = cc.placement_id
JOIN users u_co ON u_co.id = cc.complainant_id
LEFT JOIN users u_asg ON u_asg.id = cc.assigned_manager_id
WHERE cc.status IN ('submitted', 'under_investigation')
ORDER BY cc.created_at ASC;

COMMENT ON VIEW vw_complaints_queue IS
  'Company complaints awaiting Company Manager handling (submitted/under_investigation), oldest first. Resolution may lead to company suspension via the business workflow, not this view.';

-- ============================================================================
-- BACKLOG QUEUE PASS (weekly report review, account corrections, unread summary)
-- ============================================================================

-- purpose: Weekly accomplishment reports awaiting adviser review (submitted/needs_revision), oldest submission first; body text excluded from the list view.
-- sources: weekly_reports, users, student_profiles, placements, companies, files
CREATE OR REPLACE VIEW vw_weekly_report_review_queue AS
SELECT
  wr.id,
  wr.slug,
  u_st.name AS student_name,
  sp.student_id AS student_number,
  c.registered_name AS company_name,
  pl.position_title AS placement_position,
  wr.week_start_date,
  wr.week_end_date,
  wr.status,
  wr.submitted_at,
  wr.reviewed_at,
  u_rev.name AS reviewed_by_name,
  wr.review_feedback,
  f.slug AS supporting_file_slug
FROM weekly_reports wr
JOIN users u_st ON u_st.id = wr.student_id
LEFT JOIN student_profiles sp ON sp.user_id = wr.student_id
JOIN placements pl ON pl.id = wr.placement_id
JOIN companies c ON c.id = pl.company_id
LEFT JOIN users u_rev ON u_rev.id = wr.reviewed_by_id
LEFT JOIN files f ON f.id = wr.supporting_file_id
WHERE wr.status IN ('submitted', 'needs_revision')
ORDER BY wr.submitted_at ASC NULLS FIRST, wr.week_start_date ASC;

COMMENT ON VIEW vw_weekly_report_review_queue IS
  'Weekly reports awaiting adviser review (submitted or needs_revision follow-up), oldest submission first. reviewed_at is set when the adviser records the outcome; full summary body is fetched per-report, not listed here.';

-- purpose: Identity/email correction requests awaiting Admin review (pending/under_review) with proposed changes and evidence slug.
-- sources: account_correction_requests, users, files
CREATE OR REPLACE VIEW vw_account_correction_queue AS
SELECT
  acr.id,
  acr.slug,
  u_req.name AS requester_name,
  u_tgt.name AS target_name,
  u_tgt.email AS target_email,
  u_tgt.role AS target_role,
  acr.status,
  acr.reason,
  acr.proposed_changes,
  f.slug AS evidence_file_slug,
  acr.new_email_verified_at,
  u_rev.name AS reviewer_name,
  acr.review_reason,
  acr.reviewed_at,
  acr.created_at,
  acr.updated_at
FROM account_correction_requests acr
JOIN users u_req ON u_req.id = acr.requester_id
JOIN users u_tgt ON u_tgt.id = acr.target_user_id
LEFT JOIN users u_rev ON u_rev.id = acr.reviewer_id
LEFT JOIN files f ON f.id = acr.evidence_file_id
WHERE acr.status IN ('pending', 'under_review')
ORDER BY acr.created_at ASC;

COMMENT ON VIEW vw_account_correction_queue IS
  'Student/adviser/company-manager identity or email correction requests awaiting Admin review, with proposed_changes jsonb and evidence file slug. Admin only — proposed values can contain protected identity data.';

-- purpose: Per-recipient notification totals and unread counters (badge counts, oldest unread age).
-- sources: notifications, users
CREATE OR REPLACE VIEW vw_unread_notification_summary AS
SELECT
  u.id AS recipient_id,
  u.slug AS recipient_slug,
  u.name AS recipient_name,
  u.role AS recipient_role,
  count(*)::int AS total_notifications,
  count(*) FILTER (WHERE NOT n.is_read)::int AS unread_count,
  min(n.created_at) FILTER (WHERE NOT n.is_read) AS oldest_unread_at,
  max(n.created_at) AS last_notification_at
FROM notifications n
JOIN users u ON u.id = n.recipient_id
GROUP BY u.id, u.slug, u.name, u.role
ORDER BY unread_count DESC, u.name ASC;

COMMENT ON VIEW vw_unread_notification_summary IS
  'Notification inbox counters per recipient: total, unread, and oldest-unread timestamp. The app reads the caller''s own row for badge counts; this view is the admin/monitoring aggregate.';

-- ============================================================================
-- JOB MATCHING SEARCH (Option B full-text and trigram)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE OR REPLACE FUNCTION discovery_search_normalize(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(lower(public.unaccent('public.unaccent', value)), '[^a-z0-9]+', ' ', 'g'))
$$;

CREATE TABLE IF NOT EXISTS public.posting_search_documents (
  posting_id bigint PRIMARY KEY REFERENCES public.postings(id) ON DELETE CASCADE,
  title_text text NOT NULL,
  company_text text NOT NULL,
  skills_text text NOT NULL,
  body_text text NOT NULL,
  document_text text NOT NULL,
  search_vector tsvector NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS posting_search_documents_vector_gin
  ON public.posting_search_documents USING gin (search_vector);

CREATE INDEX IF NOT EXISTS posting_search_documents_document_trgm
  ON public.posting_search_documents USING gin (document_text gin_trgm_ops);

CREATE INDEX IF NOT EXISTS posting_search_documents_title_trgm
  ON public.posting_search_documents USING gin (title_text gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.posting_search_tokens (
  posting_id bigint NOT NULL REFERENCES public.postings(id) ON DELETE CASCADE,
  token text NOT NULL,
  PRIMARY KEY (posting_id, token)
);

CREATE INDEX IF NOT EXISTS posting_search_tokens_token_trgm
  ON public.posting_search_tokens USING gin (token gin_trgm_ops);

CREATE OR REPLACE FUNCTION refresh_posting_search_document(target_posting_id bigint) RETURNS void
LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  DELETE FROM public.posting_search_tokens WHERE posting_id = target_posting_id;

  WITH source AS (
    SELECT
      p.id,
      discovery_search_normalize(p.position_title) AS title_text,
      discovery_search_normalize(c.registered_name) AS company_text,
      discovery_search_normalize(COALESCE(skills.names, '')) AS skills_text,
      discovery_search_normalize(concat_ws(' ', p.description, p.responsibilities, p.qualifications)) AS body_text
    FROM public.postings p
    JOIN public.companies c ON c.id = p.company_id
    LEFT JOIN LATERAL (
      SELECT string_agg(s.name, ' ' ORDER BY s.name) AS names
      FROM public.posting_skills ps
      JOIN public.skills s ON s.id = ps.skill_id
      WHERE ps.posting_id = p.id AND s.archived_at IS NULL
    ) skills ON true
    WHERE p.id = target_posting_id
  )
  INSERT INTO public.posting_search_documents (
    posting_id,
    title_text,
    company_text,
    skills_text,
    body_text,
    document_text,
    search_vector,
    refreshed_at
  )
  SELECT
    id,
    title_text,
    company_text,
    skills_text,
    body_text,
    btrim(concat_ws(' ', title_text, company_text, skills_text, body_text)),
    setweight(to_tsvector('simple', title_text), 'A') ||
    setweight(to_tsvector('simple', skills_text), 'A') ||
    setweight(to_tsvector('simple', company_text), 'B') ||
    setweight(to_tsvector('simple', body_text), 'C'),
    now()
  FROM source
  ON CONFLICT (posting_id) DO UPDATE SET
    title_text = EXCLUDED.title_text,
    company_text = EXCLUDED.company_text,
    skills_text = EXCLUDED.skills_text,
    body_text = EXCLUDED.body_text,
    document_text = EXCLUDED.document_text,
    search_vector = EXCLUDED.search_vector,
    refreshed_at = EXCLUDED.refreshed_at;

  INSERT INTO public.posting_search_tokens (posting_id, token)
  SELECT DISTINCT d.posting_id, token
  FROM public.posting_search_documents d
  CROSS JOIN LATERAL regexp_split_to_table(d.document_text, '\s+') AS token
  WHERE d.posting_id = target_posting_id AND token <> ''
  ON CONFLICT DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION posting_search_refresh_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM refresh_posting_search_document(NEW.id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION company_search_refresh_postings() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target record;
BEGIN
  FOR target IN SELECT id FROM public.postings WHERE company_id = NEW.id LOOP
    PERFORM refresh_posting_search_document(target.id);
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION posting_skill_search_refresh() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM refresh_posting_search_document(OLD.posting_id);
    RETURN OLD;
  END IF;
  PERFORM refresh_posting_search_document(NEW.posting_id);
  IF TG_OP = 'UPDATE' AND OLD.posting_id <> NEW.posting_id THEN
    PERFORM refresh_posting_search_document(OLD.posting_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION skill_search_refresh_postings() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT DISTINCT ps.posting_id
    FROM public.posting_skills ps
    WHERE ps.skill_id = NEW.id
  LOOP
    PERFORM refresh_posting_search_document(target.posting_id);
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posting_search_refresh ON public.postings;
CREATE TRIGGER posting_search_refresh
AFTER INSERT OR UPDATE OF position_title, description, responsibilities, qualifications, company_id
ON public.postings FOR EACH ROW EXECUTE FUNCTION posting_search_refresh_row();

DROP TRIGGER IF EXISTS company_search_refresh ON public.companies;
CREATE TRIGGER company_search_refresh
AFTER UPDATE OF registered_name
ON public.companies FOR EACH ROW
WHEN (OLD.registered_name IS DISTINCT FROM NEW.registered_name)
EXECUTE FUNCTION company_search_refresh_postings();

DROP TRIGGER IF EXISTS posting_skill_search_refresh ON public.posting_skills;
CREATE TRIGGER posting_skill_search_refresh
AFTER INSERT OR UPDATE OR DELETE
ON public.posting_skills FOR EACH ROW EXECUTE FUNCTION posting_skill_search_refresh();

DROP TRIGGER IF EXISTS skill_search_refresh ON public.skills;
CREATE TRIGGER skill_search_refresh
AFTER UPDATE OF name, archived_at
ON public.skills FOR EACH ROW
WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.archived_at IS DISTINCT FROM NEW.archived_at)
EXECUTE FUNCTION skill_search_refresh_postings();

DELETE FROM public.posting_search_documents d
WHERE NOT EXISTS (SELECT 1 FROM public.postings p WHERE p.id = d.posting_id);

WITH source AS (
  SELECT
    p.id,
    discovery_search_normalize(p.position_title) AS title_text,
    discovery_search_normalize(c.registered_name) AS company_text,
    discovery_search_normalize(COALESCE(skills.names, '')) AS skills_text,
    discovery_search_normalize(concat_ws(' ', p.description, p.responsibilities, p.qualifications)) AS body_text
  FROM public.postings p
  JOIN public.companies c ON c.id = p.company_id
  LEFT JOIN LATERAL (
    SELECT string_agg(s.name, ' ' ORDER BY s.name) AS names
    FROM public.posting_skills ps
    JOIN public.skills s ON s.id = ps.skill_id
    WHERE ps.posting_id = p.id AND s.archived_at IS NULL
  ) skills ON true
)
INSERT INTO public.posting_search_documents (
  posting_id,
  title_text,
  company_text,
  skills_text,
  body_text,
  document_text,
  search_vector,
  refreshed_at
)
SELECT
  id,
  title_text,
  company_text,
  skills_text,
  body_text,
  btrim(concat_ws(' ', title_text, company_text, skills_text, body_text)),
  setweight(to_tsvector('simple', title_text), 'A') ||
  setweight(to_tsvector('simple', skills_text), 'A') ||
  setweight(to_tsvector('simple', company_text), 'B') ||
  setweight(to_tsvector('simple', body_text), 'C'),
  now()
FROM source
ON CONFLICT (posting_id) DO UPDATE SET
  title_text = EXCLUDED.title_text,
  company_text = EXCLUDED.company_text,
  skills_text = EXCLUDED.skills_text,
  body_text = EXCLUDED.body_text,
  document_text = EXCLUDED.document_text,
  search_vector = EXCLUDED.search_vector,
  refreshed_at = EXCLUDED.refreshed_at;

INSERT INTO public.posting_search_tokens (posting_id, token)
SELECT DISTINCT d.posting_id, token
FROM public.posting_search_documents d
CROSS JOIN LATERAL regexp_split_to_table(d.document_text, '\s+') AS token
WHERE token <> ''
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.skill_search_aliases (
  alias text PRIMARY KEY,
  terms text[] NOT NULL,
  skill_slug text REFERENCES public.skills(slug) ON UPDATE CASCADE ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

