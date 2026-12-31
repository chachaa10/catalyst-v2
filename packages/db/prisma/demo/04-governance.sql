INSERT INTO policy_documents (slug, policy_type, version, title, content_url, inline_body, effective_at, is_current, archived_at, archived_by_id, archive_reason, created_by_id, updated_by_id, created_at, updated_at)
SELECT
  'demo10-policy-' || g.i,
  (CASE WHEN g.i % 2 = 1 THEN 'terms_and_conditions' ELSE 'data_privacy_notice' END)::"PolicyType",
  'demo10-' || g.i,
  CASE WHEN g.i % 2 = 1 THEN 'Terms and Conditions (archived revision)' ELSE 'Data Privacy Notice (archived revision)' END,
  NULL,
  CASE WHEN g.i % 2 = 1 THEN 'This archived revision was replaced by the current Terms and Conditions. It is retained to show the policy that applied to acceptances recorded during its effective period. Do not use this revision for new enrollments.' ELSE 'This archived revision was replaced by the current Data Privacy Notice. It is retained to show the privacy information provided during its effective period. The current notice governs new accounts and current processing.' END,
  timestamptz '2025-01-15 09:00:00+00' + make_interval(days => (g.i * 30)),
  false,
  timestamptz '2025-01-15 09:00:00+00' + make_interval(days => (g.i * 30 + 180)),
  admin.id,
  'Replaced by the current policy revision published by the school.',
  admin.id,
  admin.id,
  timestamptz '2025-01-10 09:00:00+00' + make_interval(days => (g.i * 30)),
  timestamptz '2025-01-15 09:00:00+00' + make_interval(days => (g.i * 30 + 180))
FROM generate_series(1, 4) AS g(i)
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO system_settings (setting_key, setting_value, updated_by_id, created_at, updated_at)
SELECT
  (ARRAY['demo10-notification.retention_days', 'demo10-email.enabled', 'demo10-uploads.enabled', 'demo10-export.enabled', 'demo10-notification.batch_size', 'demo10-worker.max_attempts', 'demo10-pagination.default_page_size', 'demo10-rate_limit.max_requests', 'demo10-feature.ai_assistant.enabled', 'demo10-demo.seed_label']::text[])[g.i],
  CASE g.i
    WHEN 1 THEN '90'::jsonb
    WHEN 2 THEN 'false'::jsonb
    WHEN 3 THEN 'false'::jsonb
    WHEN 4 THEN 'false'::jsonb
    WHEN 5 THEN '25'::jsonb
    WHEN 6 THEN '3'::jsonb
    WHEN 7 THEN '20'::jsonb
    WHEN 8 THEN '100'::jsonb
    WHEN 9 THEN 'false'::jsonb
    ELSE '"demo10-local"'::jsonb
  END,
  admin.id,
  timestamptz '2026-06-01 09:00:00+00' + make_interval(days => g.i),
  timestamptz '2026-06-01 09:00:00+00' + make_interval(days => g.i)
FROM generate_series(1, 10) AS g(i)
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO feature_flags (flag_key, enabled, description, updated_by_id, created_at, updated_at)
SELECT
  (ARRAY['demo10-ai-resume-assistant', 'demo10-ai-weekly-report-assistant', 'demo10-ai-semantic-matching', 'demo10-external-email-sending', 'demo10-export-generation', 'demo10-storage-reconciliation']::text[])[g.i],
  false,
  (ARRAY['Local demo10 inert flag for a deferred resume assistant. Disabled.', 'Local demo10 inert flag for a deferred weekly report assistant. Disabled.', 'Local demo10 inert flag for deferred semantic matching. Disabled.', 'Local demo10 inert flag preventing external email sending for demo records. Disabled.', 'Local demo10 inert flag for demo export generation. Disabled.', 'Local demo10 inert flag for demo storage reconciliation. Disabled.']::text[])[g.i],
  admin.id,
  timestamptz '2026-06-01 09:00:00+00' + make_interval(days => g.i),
  timestamptz '2026-06-01 09:00:00+00' + make_interval(days => g.i)
FROM generate_series(1, 6) AS g(i)
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT (flag_key) DO NOTHING;

INSERT INTO announcements (slug, author_id, title, body, scope_type, term_id, program_id, year_level, section_id, publish_at, expires_at, status, archived_at, archived_by_id, archive_reason, created_at, updated_at)
SELECT
  'demo10-announcement-' || src.i,
  src.author_id,
  replace(replace(replace((ARRAY['OJT orientation on {d7} at the Audio Visual Room, Building B', 'Submission of signed endorsement letters until {d14}', 'Pre-deployment briefing on {d3} at the school gymnasium', 'Weekly accomplishment report window opens on {d7}', 'Safety briefing for deploying students on {d3}', 'Adviser consultation hours this week at the OJT office', 'Community partner visit on {d14}, call time at 7:30 a.m.', 'Updated requirements checklist for this term', 'Deployment departure reminder for host assignments', 'Completion requirements check on {d14}', 'Medical certificate submission until {d7}', 'Daily time record review with advisers on {d3}', 'Host supervisor orientation for partner companies on {d14}', 'Barangay immersion briefing on {d7} at the barangay hall', 'Final report writing workshop on {d3} at the library', 'Exit clearance schedule starting {d7}', 'Midterm progress check and DTR validation on {d14}', 'Uniform and identification check before deployment on {d3}', 'Parents orientation for new OJT students on {d7}', 'Submission of signed training agreements until {d14}']::text[])[1 + ((src.i - 1) % 20)], '{d3}', to_char(src.publish_at + make_interval(days => 3), 'FMMonth DD, YYYY')), '{d7}', to_char(src.publish_at + make_interval(days => 7), 'FMMonth DD, YYYY')), '{d14}', to_char(src.publish_at + make_interval(days => 14), 'FMMonth DD, YYYY')),
  replace(replace(replace((ARRAY['All students in the covered sections must attend the orientation on {d7}. Bring your school identification card and a printed copy of your requirements checklist. Students assigned to host offices in Pasig and Mandaluyong should stay after the program for their deployment briefing.', 'Please submit the signed endorsement letter to the OJT office until {d14}. Have the host supervisor sign the conformity page before submission. Late submissions will be recorded in the deployment list for the next batch.', 'A pre-deployment briefing will be held on {d3} at the school gymnasium. Topics include duty hours, daily time record submission, proper dress code, and emergency reporting through your adviser. Attendance will be checked by section.', 'The submission window for weekly accomplishment reports opens on {d7}. Encode your accomplished tasks and hours rendered for the week and have your host supervisor confirm the entries before you upload the signed copy.', 'Deploying students must attend the safety briefing on {d3}. Bring your completed emergency contact form and medical certificate. The school nurse will collect the health declaration forms at the registration table.', 'Adviser consultation hours for this week will be held at the OJT office, Room 204. Students may ask about placement schedules, incomplete requirements, and report formats. Please bring your student handbook for record checking.', 'Our community partner will visit the campus on {d14}. Call time for student ushers is 7:30 a.m. at the main lobby. Wear the prescribed uniform and bring your identification card for the company registration desk.', 'The updated requirements checklist is now posted in the portal. Please resolve flagged items such as the PSA copy, medical certificate, and signed training agreement with your adviser before the next document review.', 'Students scheduled for deployment this month should confirm their departure details with their adviser. Verify your host supervisor name, office address, and first duty date before you travel to the host office.', 'Completion requirements will be checked on {d14}. Prepare your final report, exit clearance form, and certificate of completion documents. Advisers will list remaining deficiencies by section after the check.', 'Please submit your medical certificate until {d7}. The certificate must show that you are fit for onsite duty and must be issued within the current year. Scanned copies must be clear and complete.', 'Advisers will review daily time records on {d3}. Students should reconcile late arrivals and approved absences with the host supervisor logbook before the records are encoded in the portal.', 'Host supervisors from partner companies are invited to an orientation on {d14}. The discussion will cover duty schedules, student evaluation forms, and incident reporting during the internship period.', 'Students assigned to the barangay immersion program will have a briefing on {d7} at the barangay hall. Bring your encoded survey forms and accomplish the daily journal entry for the community visit.', 'A final report writing workshop will be held on {d3} at the school library. Bring your weekly reports and daily time records so your adviser can check the accomplishment entries before printing.', 'Exit clearance encoding starts on {d7}. Students must secure the signatures of the host supervisor, adviser, and OJT coordinator before the certificate of completion is released.', 'A midterm progress check and daily time record validation will be conducted on {d14}. Host supervisors will confirm hours rendered, and advisers will flag students with incomplete weekly reports.', 'Before deployment on {d3}, students must pass the uniform and identification check at the OJT office. Wear the prescribed uniform, bring your school identification card, and secure your company visitor pass.', 'Parents and guardians of new OJT students are invited to an orientation on {d7} at the school gymnasium. The program will explain duty hours, transportation allowances, and emergency contacts for host assignments.', 'Please submit the signed training agreement until {d14}. The agreement must be signed by the company representative, the student, and the school representative before the endorsement letter is released.']::text[])[1 + ((src.i - 1) % 20)], '{d3}', to_char(src.publish_at + make_interval(days => 3), 'FMMonth DD, YYYY')), '{d7}', to_char(src.publish_at + make_interval(days => 7), 'FMMonth DD, YYYY')), '{d14}', to_char(src.publish_at + make_interval(days => 14), 'FMMonth DD, YYYY')),

  src.scope_type_text::"AnnouncementScopeType",
  CASE WHEN src.scope_type_text = 'term' THEN src.term_id WHEN src.scope_type_text = 'section' THEN src.section_term_id ELSE NULL END,
  CASE WHEN src.scope_type_text IN ('program', 'year_level') THEN src.program_id WHEN src.scope_type_text = 'section' THEN src.section_program_id ELSE NULL END,
  CASE WHEN src.scope_type_text = 'year_level' THEN 1 + ((src.i - 1) % 4) WHEN src.scope_type_text = 'section' THEN src.section_year_level ELSE NULL END,
  CASE WHEN src.scope_type_text = 'section' THEN src.section_id ELSE NULL END,
  src.publish_at,
  CASE WHEN src.status_text = 'draft' THEN NULL ELSE src.publish_at + make_interval(days => 30) END,
  src.status_text::"AnnouncementStatus",
  CASE WHEN src.status_text = 'archived' THEN src.publish_at + make_interval(days => 7) ELSE NULL END,
  CASE WHEN src.status_text = 'archived' THEN src.admin_id ELSE NULL END,
  CASE WHEN src.status_text = 'archived' THEN 'Superseded by a newer announcement for the same cohort.' ELSE NULL END,
  src.publish_at - make_interval(days => 1),
  CASE WHEN src.status_text = 'archived' THEN src.publish_at + make_interval(days => 7) ELSE src.publish_at END
FROM (
  SELECT
    g.i,
    author.id AS author_id,
    admin.id AS admin_id,
    term.id AS term_id,
    prog.id AS program_id,
    sec.id AS section_id,
    sec.term_id AS section_term_id,
    sec.program_id AS section_program_id,
    sec.year_level AS section_year_level,
    (ARRAY['system_wide', 'term', 'program', 'year_level', 'section']::text[])[1 + ((g.i - 1) % 5)] AS scope_type_text,
    CASE WHEN g.i % 10 = 9 THEN 'archived' WHEN g.i % 10 = 8 THEN 'draft' ELSE 'published' END AS status_text,
    CASE WHEN g.i % 10 = 8 THEN timestamptz '2026-10-01 09:00:00+00' + make_interval(days => ((g.i * 3) % 90), hours => (g.i % 8)) ELSE timestamptz '2026-06-01 09:00:00+00' + make_interval(days => ((g.i * 3) % 120), hours => (g.i % 8)) END AS publish_at
  FROM generate_series(1, 60) AS g(i)
  JOIN users author ON author.slug = CASE WHEN g.i % 3 = 0 THEN 'seed-admin' ELSE 'demo10-adviser-' || (1 + ((g.i - 1) % 10)) END
  JOIN users admin ON admin.slug = 'seed-admin'
  JOIN academic_terms term ON term.slug = 'seed-term'
  CROSS JOIN LATERAL (
    SELECT p.id FROM programs p WHERE p.status = 'active' ORDER BY p.slug LIMIT 1 OFFSET (g.i % GREATEST(1, (SELECT count(*)::integer FROM programs p2 WHERE p2.status = 'active')))
  ) prog
  CROSS JOIN LATERAL (
    SELECT s.id, s.term_id, s.program_id, s.year_level FROM sections s WHERE s.status = 'active' ORDER BY s.slug LIMIT 1 OFFSET (g.i % GREATEST(1, (SELECT count(*)::integer FROM sections s2 WHERE s2.status = 'active')))
  ) sec
) src
ON CONFLICT (slug) DO NOTHING;

INSERT INTO announcement_files (announcement_id, file_id, created_at)
SELECT
  announcement.id,
  file.id,
  announcement.publish_at + make_interval(hours => 1)
FROM generate_series(1, 40) AS g(i)
JOIN announcements announcement ON announcement.slug = 'demo10-announcement-' || g.i
JOIN files file ON file.slug = 'demo10-file-' || (301 + ((g.i - 1) % 17))
ON CONFLICT (announcement_id, file_id) DO NOTHING;

INSERT INTO account_correction_requests (slug, requester_id, target_user_id, proposed_changes, previous_values, applied_values, reason, evidence_file_id, new_email_verified_at, reviewer_id, review_reason, status, record_version, reviewed_at, created_at, updated_at)
SELECT
  'demo10-correction-' || src.i,
  src.user_id,
  src.user_id,
  jsonb_build_object('givenName', src.first_name, 'surname', src.last_name, 'email', 'demo10.student' || src.i || '@demo.invalid'),
  CASE WHEN src.status_text IN ('pending', 'under_review') THEN jsonb_build_object('givenName', src.current_first_name, 'surname', src.current_last_name, 'email', src.current_email) ELSE jsonb_build_object('givenName', src.previous_first_name, 'surname', src.previous_last_name, 'email', 'demo10.previous' || src.i || '@demo.invalid') END,
  CASE WHEN src.status_text = 'approved' THEN jsonb_build_object('givenName', src.first_name, 'surname', src.last_name, 'email', 'demo10.student' || src.i || '@demo.invalid') ELSE NULL END,
  src.reason_text,
  src.evidence_file_id,
  CASE WHEN src.status_text = 'approved' THEN src.created_at + make_interval(days => 1) ELSE NULL END,
  src.reviewer_id,
  CASE WHEN src.status_text = 'approved' THEN 'Checked against the PSA copy and Form 138 submitted by the student. The profile was corrected as requested.' WHEN src.status_text = 'rejected' THEN 'The submitted copy is not legible enough to support the requested spelling. Please upload a clear scan of the PSA birth certificate or report card.' ELSE NULL END,
  src.status_text::"ProtectedChangeStatus",
  1,
  src.reviewed_at,
  src.created_at,
  COALESCE(src.reviewed_at, src.created_at + make_interval(days => 1))
FROM (
  SELECT
    g.i,
    usr.id AS user_id,
    usr.given_name AS current_first_name,
    usr.surname AS current_last_name,
    usr.email AS current_email,
    CASE WHEN CASE WHEN g.i % 6 IN (1, 2, 3) THEN 'approved' WHEN g.i % 6 = 4 THEN 'rejected' WHEN g.i % 6 = 5 THEN 'under_review' ELSE 'pending' END IN ('approved', 'rejected', 'under_review') THEN CASE WHEN g.i % 2 = 0 THEN admin.id ELSE adviser.id END ELSE NULL END AS reviewer_id,
    CASE WHEN CASE WHEN g.i % 6 IN (1, 2, 3) THEN 'approved' WHEN g.i % 6 = 4 THEN 'rejected' WHEN g.i % 6 = 5 THEN 'under_review' ELSE 'pending' END IN ('approved', 'rejected') THEN timestamptz '2026-06-05 09:00:00+00' + make_interval(days => ((g.i * 2) % 100) + 3, hours => (g.i % 6)) ELSE NULL END AS reviewed_at,
    CASE WHEN g.i % 6 IN (1, 2, 3) THEN 'approved' WHEN g.i % 6 = 4 THEN 'rejected' WHEN g.i % 6 = 5 THEN 'under_review' ELSE 'pending' END AS status_text,
    (ARRAY['Maria', 'Jose', 'Ana', 'Juan', 'Rosa', 'Mark', 'Grace', 'Carlo', 'Liza', 'Ramon', 'Katrina', 'Paolo']::text[])[1 + ((g.i - 1) % 12)] AS first_name,
    (ARRAY['Santos', 'Reyes', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Ramos', 'Navarro', 'Salazar', 'Mercado', 'Aguilar', 'Cortez']::text[])[1 + ((g.i * 5 - 1) % 12)] AS last_name,
    (ARRAY['Jose', 'Maria', 'Ana', 'Rosa', 'Juan', 'Grace', 'Mark', 'Liza', 'Carlo', 'Katrina', 'Ramon', 'Paolo']::text[])[1 + ((g.i - 1) % 12)] AS previous_first_name,
    (ARRAY['Reyes', 'Santos', 'Mendoza', 'Garcia', 'Flores', 'Torres', 'Navarro', 'Ramos', 'Mercado', 'Salazar', 'Cortez', 'Aguilar']::text[])[1 + ((g.i * 7 - 1) % 12)] AS previous_last_name,
    (ARRAY['My surname is encoded with one letter exchanged compared with my PSA birth certificate and Form 138. Please correct it before my endorsement letter is printed.', 'The email address in my account is an old address that I no longer open. Please change it to the email address included in this request.', 'My middle name initial was recorded incorrectly in the portal, but my report card and PSA copy show the correct initial. Please fix the entry for my certificate.', 'The order of my given names is reversed in the portal compared with my enrollment record. Please fix it before the completion certificates are generated.', 'I updated my contact email after my old mailbox was locked. The new address is included in this request for verification.', 'My surname spelling was flagged during the adviser record check. Please base the correction on my PSA birth certificate.', 'The email address in my enrollment record belongs to a classmate who encoded my form. Please replace it with my own address in this request.']::text[])[1 + ((g.i - 1) % 7)] AS reason_text,
    evidence.id AS evidence_file_id,
    timestamptz '2026-06-05 09:00:00+00' + make_interval(days => ((g.i * 2) % 100), hours => (g.i % 6)) AS created_at
  FROM generate_series(1, 70) AS g(i)
  JOIN users usr ON usr.slug = 'demo10-student-' || (1 + ((g.i - 1) % 500))
  JOIN users admin ON admin.slug = 'seed-admin'
  JOIN users adviser ON adviser.slug = 'demo10-adviser-' || (1 + ((g.i - 1) % 10))
  LEFT JOIN files evidence ON evidence.slug = CASE WHEN g.i % 3 = 0 THEN 'demo10-file-' || (316 + (1 + ((g.i - 1) % 500))) ELSE NULL END
) src
ON CONFLICT (slug) DO NOTHING;

INSERT INTO privacy_requests (slug, requester_id, request_type, description, status, handler_id, decision_reason, decided_at, created_at, updated_at)
SELECT
  'demo10-privacy-request-' || src.i,
  src.requester_id,
  src.request_type_text::"PrivacyRequestType",
  src.description_text,
  src.status_text::"PrivacyRequestStatus",
  CASE WHEN src.status_text = 'pending' THEN NULL ELSE src.admin_id END,
  CASE
    WHEN src.status_text IN ('approved', 'fulfilled') THEN CASE src.request_type_text
      WHEN 'access' THEN 'Your copy was prepared from your profile, submissions, and placement history and sent to the email address on file.'
      WHEN 'correction' THEN 'Checked against your PSA copy and Form 138. Your profile was corrected and the previous value was retained in the audit record.'
      WHEN 'objection' THEN 'Your objection was recorded. Nonessential announcements to your mobile number were stopped.'
      WHEN 'erasure_blocking' THEN 'Your display photo and resume were hidden from public listings while enrollment records required by the school are retained.'
      WHEN 'portability' THEN 'Your submitted requirements and weekly reports were prepared in a portable file and sent to the email address on file.'
      ELSE 'Optional text message announcements were turned off. Required notices about submissions and deployment will still be sent.'
    END
    WHEN src.status_text = 'rejected' THEN 'We cannot complete this request as submitted. Please check the guidance in your account messages or visit the OJT office for assistance.'
    ELSE NULL
  END,
  CASE WHEN src.status_text IN ('approved', 'fulfilled', 'rejected') THEN src.created_at + make_interval(days => 4) ELSE NULL END,
  src.created_at,
  CASE WHEN src.status_text IN ('approved', 'fulfilled', 'rejected') THEN src.created_at + make_interval(days => 4) ELSE src.created_at + make_interval(days => 1) END
FROM (
  SELECT
    g.i,
    requester.id AS requester_id,
    admin.id AS admin_id,
    (ARRAY['access', 'correction', 'objection', 'erasure_blocking', 'portability', 'consent_withdrawal']::text[])[1 + ((g.i - 1) % 6)] AS request_type_text,
    (ARRAY['Good day. Please send me a copy of the personal information in my account, including my profile, placement history, and submitted requirements.', 'Good day. My middle name initial in the profile is incorrect compared with my PSA birth certificate. Please correct it based on the copy I submitted.', 'Good day. I object to the use of my mobile number for nonessential announcements. Please keep my number only for notices about my placement and submissions.', 'Good day. Please restrict the use of my profile photo and resume in public listings while I confirm which documents should remain in my account.', 'Good day. Please provide a copy of my submitted requirements and weekly reports in a portable file so I can keep a personal copy.', 'Good day. I withdraw consent for optional text message announcements. Please continue to send notices that are required for my internship.']::text[])[1 + ((g.i - 1) % 6)] AS description_text,
    CASE WHEN g.i % 5 = 0 THEN 'pending' WHEN g.i % 5 = 1 THEN 'under_review' WHEN g.i % 5 = 2 THEN 'approved' WHEN g.i % 5 = 3 THEN 'fulfilled' ELSE 'rejected' END AS status_text,
    timestamptz '2026-06-10 09:00:00+00' + make_interval(days => ((g.i * 2) % 110), hours => (g.i % 6)) AS created_at
  FROM generate_series(1, 60) AS g(i)
  JOIN users requester ON requester.slug = CASE WHEN g.i % 10 = 0 THEN 'demo10-employer-' || (1 + ((g.i - 1) % 60)) WHEN g.i % 10 = 5 THEN 'demo10-adviser-' || (1 + ((g.i - 1) % 10)) ELSE 'demo10-student-' || (1 + ((g.i - 1) % 500)) END
  JOIN users admin ON admin.slug = 'seed-admin'
) src
ON CONFLICT (slug) DO NOTHING;

INSERT INTO communication_threads (slug, subject_type, subject_id, subject_slug, title, status, created_by_id, created_at, updated_at)
SELECT
  'demo10-thread-' || src.i,
  src.subject_type_text::"ThreadSubjectType",
  src.subject_id,
  src.subject_slug,
  src.title_text,
  src.status_text::"ThreadStatus",
  src.created_by_id,
  src.created_at,
  src.created_at + make_interval(days => src.updated_offset_days)
FROM (
  SELECT
    g.i,
    CASE WHEN g.i % 3 = 1 THEN 'account_correction' WHEN g.i % 3 = 2 THEN 'company_verification' ELSE 'placement_request' END AS subject_type_text,
    CASE WHEN g.i % 3 = 1 THEN correction.id WHEN g.i % 3 = 2 THEN COALESCE(company.id, correction.id) ELSE COALESCE(placement.id, correction.id) END AS subject_id,
    CASE WHEN g.i % 3 = 1 THEN correction.slug WHEN g.i % 3 = 2 THEN COALESCE(company.slug, correction.slug) ELSE COALESCE(placement.slug, correction.slug) END AS subject_slug,
    CASE
      WHEN g.i % 3 = 1 THEN (ARRAY['Correction of surname spelling for endorsement letter', 'Email address update before deployment', 'Middle name initial mismatch in school record', 'Given name order for completion certificate', 'PSA spelling versus portal record', 'Contact email correction for adviser notices']::text[])[1 + (((g.i - 1) / 3) % 6)]
      WHEN g.i % 3 = 2 THEN (ARRAY['Verification of updated business permit', 'Registration certificate check for new host company', 'Training agreement details for company accreditation', 'Company representative claim and document check', 'Updated host company profile and duty schedule', 'Permit validity confirmation for deployment']::text[])[1 + (((g.i - 1) / 3) % 6)]
      ELSE (ARRAY['Deployment schedule and endorsement letter release', 'First duty day reporting instructions', 'Signed conformity form submission', 'Weekly report schedule for host assignment', 'Medical certificate and requirements follow-up', 'Exit clearance and final report reminder']::text[])[1 + (((g.i - 1) / 3) % 6)]
    END AS title_text,
    CASE WHEN g.i % 10 = 9 THEN 'archived' WHEN g.i % 10 = 8 THEN 'closed' ELSE 'open' END AS status_text,
    creator.id AS created_by_id,
    timestamptz '2026-06-15 09:00:00+00' + make_interval(days => ((g.i * 2) % 100), hours => (g.i % 6)) AS created_at,
    5 AS updated_offset_days
  FROM generate_series(1, 100) AS g(i)
  JOIN users creator ON creator.slug = CASE WHEN g.i % 3 = 1 THEN 'demo10-student-' || (1 + ((g.i - 1) % 70)) WHEN g.i % 3 = 2 THEN 'demo10-employer-' || (1 + ((g.i - 1) % 60)) ELSE 'demo10-student-' || (1 + ((g.i - 1) % 200)) END
  LEFT JOIN account_correction_requests correction ON correction.slug = 'demo10-correction-' || (1 + ((g.i - 1) % 70))
  LEFT JOIN companies company ON company.slug = 'demo10-company-' || (1 + ((g.i - 1) % 60))
  LEFT JOIN placements placement ON placement.slug = 'demo10-placement-' || (1 + ((g.i - 1) % 200))
) src
ON CONFLICT (slug) DO NOTHING;

INSERT INTO thread_participants (thread_id, user_id, participant_role, last_read_at, joined_at, updated_at)
SELECT
  thread.id,
  usr.id,
  src.role_text::"ParticipantRole",
  CASE WHEN src.p % 4 = 0 THEN NULL ELSE src.joined_at + make_interval(days => 2) END,
  src.joined_at,
  CASE WHEN src.p % 4 = 0 THEN src.joined_at + make_interval(days => 1) ELSE src.joined_at + make_interval(days => 2) END
FROM (
  SELECT
    g.p,
    CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END AS thread_i,
    CASE WHEN g.p <= 100 THEN 1 ELSE 2 END AS slot,
    CASE
      WHEN g.p > 100 THEN CASE WHEN (CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 3 = 2 THEN 'seed-admin' ELSE 'demo10-adviser-' || (1 + (((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) - 1) % 10)) END
      ELSE CASE
        WHEN (CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 3 = 1 THEN 'demo10-student-' || (1 + (((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) - 1) % 70))
        WHEN (CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 3 = 2 THEN 'demo10-employer-' || (1 + (((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) - 1) % 60))
        ELSE 'demo10-student-' || (1 + (((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) - 1) % 200))
      END
    END AS user_slug,
    CASE
      WHEN g.p > 100 THEN CASE WHEN (CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 3 = 2 THEN 'admin' ELSE 'adviser' END
      ELSE CASE WHEN (CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 3 = 2 THEN 'company_representative' ELSE 'student' END
    END AS role_text,
    timestamptz '2026-06-15 09:00:00+00' + make_interval(days => ((((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) * 2) % 100) + CASE WHEN g.p > 100 THEN 1 ELSE 0 END), hours => ((CASE WHEN g.p <= 100 THEN g.p ELSE g.p - 100 END) % 6)) AS joined_at
  FROM generate_series(1, 200) AS g(p)
) src
JOIN communication_threads thread ON thread.slug = 'demo10-thread-' || src.thread_i
JOIN users usr ON usr.slug = src.user_slug
ON CONFLICT (thread_id, user_id) DO NOTHING;

INSERT INTO thread_messages (slug, thread_id, sender_id, body, created_at)
SELECT
  'demo10-message-' || src.i,
  thread.id,
  sender.id,
  CASE
    WHEN src.slot = 1 AND src.kind = 1 THEN (ARRAY['Good day po. My surname was encoded with one letter exchanged compared with my PSA birth certificate. I attached a clear copy in this thread for checking. Thank you.', 'Good day po. The middle name initial in my profile does not match my Form 138. Kindly check the attached copy and advise if you need a clearer scan.', 'Good day po. I requested an email correction because the address in my account belongs to a classmate. Please confirm once the new address is saved.', 'Good day po. My given names are reversed in the portal compared with my enrollment record. I will submit the PSA copy if the scan I sent is not clear.', 'Good day po. Following up on my correction request. My endorsement letter is scheduled for release this week, so kindly advise if the spelling is now fixed.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.slot = 1 AND src.kind = 2 THEN (ARRAY['Good day. We uploaded our updated business permit and registration certificate for this year. Kindly advise if the training agreement details are also needed.', 'Good day. Our company representative updated the office address and contact number. Please confirm if a new registration certificate must be submitted.', 'Good day. We received deployment inquiries from two sections. May we confirm the duty schedule and evaluation form before we accept the students?', 'Good day. I attached our company profile and the latest business permit. Please tell us if the registration certificate copy is already received.', 'Good day. Our operations manager changed. I submitted the proof of authority for the new representative in this thread for verification.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.slot = 1 THEN (ARRAY['Good day po. I confirmed my first duty schedule with our host supervisor. May I ask if my endorsement letter is ready for pick-up at the OJT office?', 'Good day po. I attached my signed conformity form and medical certificate. Kindly advise if the host supervisor signature page is complete.', 'Good day po. Our host office asked for the student evaluation form. Please advise where I can get a printed copy before Friday.', 'Good day po. I will report to the host office at 8:00 a.m. on my first duty day. Please confirm if I should bring the original endorsement letter.', 'Good day po. My weekly report for last week was signed by the host supervisor. I uploaded the scan here for advisement before submission.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.slot = 2 AND src.kind = 1 THEN (ARRAY['Good day. We compared your request with your Form 138 and the attached PSA copy. Please confirm the email address you want on your endorsement letter.', 'Good day. The scan you sent is readable. We will correct the middle name initial and retain the previous entry in the audit record.', 'Good day. Please upload a clearer copy of your PSA birth certificate. The surname letters are blurred in the current scan.', 'Good day. Your correction was approved after checking against your school record. Please verify your profile and tell us if any spelling remains incorrect.', 'Good day. Noted on the reversed given names. We will update the profile before the completion certificates are generated.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.slot = 2 AND src.kind = 2 THEN (ARRAY['Good day. Thank you for submitting the documents. The OJT coordinator will verify the permit validity and training agreement before the company is confirmed as an active host.', 'Good day. We received the updated office address. Please also upload the renewed business permit so the company record can be approved.', 'Good day. The duty schedule you sent is noted. Please send the evaluation form signed by your operations manager before the first deployment week.', 'Good day. Your company documents were checked. We will update the accreditation status after the coordinator confirms the registration expiry date.', 'Good day. Noted on the change of operations manager. Please keep the proof of authority in this thread until verification is completed.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.slot = 2 THEN (ARRAY['Good day. Your endorsement letter is ready at the OJT office. Please bring your school identification card and report to the host office by 8:00 a.m. on your first duty day.', 'Good day. We received your signed conformity form. The medical certificate scan is clear, so no additional document is needed at this stage.', 'Good day. You may get the printed evaluation form from the OJT office window before Friday. Have your host supervisor sign it after the first week of duty.', 'Good day. Please bring the original endorsement letter and leave a photocopy with the host supervisor. Message this thread after your first duty day.', 'Good day. Your weekly report scan was received. Please also upload the signed daily time record so your hours can be validated.']::text[])[1 + ((src.thread_i - 1) % 5)]
    WHEN src.kind = 1 THEN (ARRAY['Following up po. I uploaded a clearer PSA scan in the correction request. Please confirm once the profile spelling is updated.', 'Thank you po. I will wait for the adviser decision in this thread before I request the endorsement letter.', 'Good day po. The new email address can now receive messages. Please advise if the correction needs another supporting document from my side.']::text[])[1 + ((src.thread_i - 1) % 3)]
    WHEN src.kind = 2 THEN (ARRAY['Following up on our permit verification. Our company representative can submit the original registration certificate if a physical copy is required.', 'Thank you. We will coordinate the duty schedule with our operations manager and post the signed copy in this thread.', 'Good day. Please advise if the updated evaluation form should be signed before or after the first duty week of the student.']::text[])[1 + ((src.thread_i - 1) % 3)]
    ELSE (ARRAY['Following up po. I submitted the signed evaluation form to our host supervisor today. I will upload the scan once it is signed.', 'Thank you po. I will message here after my first duty day and attach the signed daily time record for validation.', 'Good day po. My host supervisor confirmed the reporting time. I will bring the endorsement letter and school identification card tomorrow.']::text[])[1 + ((src.thread_i - 1) % 3)]
  END,
  src.created_at
FROM (
  SELECT
    g.i,
    CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END AS thread_i,
    (CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) % 3 AS kind,
    CASE WHEN g.i <= 100 THEN 1 WHEN g.i <= 200 THEN 2 ELSE 3 END AS slot,
    CASE
      WHEN g.i > 100 AND g.i <= 200 THEN CASE WHEN (CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) % 3 = 2 THEN 'seed-admin' ELSE 'demo10-adviser-' || (1 + (((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) - 1) % 10)) END
      ELSE CASE
        WHEN (CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) % 3 = 1 THEN 'demo10-student-' || (1 + (((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) - 1) % 70))
        WHEN (CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) % 3 = 2 THEN 'demo10-employer-' || (1 + (((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) - 1) % 60))
        ELSE 'demo10-student-' || (1 + (((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) - 1) % 200))
      END
    END AS sender_slug,
    timestamptz '2026-06-15 09:00:00+00' + make_interval(days => ((((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) * 2) % 100) + CASE WHEN g.i <= 100 THEN 0 WHEN g.i <= 200 THEN 1 ELSE 2 END), hours => ((CASE WHEN g.i <= 100 THEN g.i WHEN g.i <= 200 THEN g.i - 100 ELSE g.i - 200 END) % 6)) AS created_at
  FROM generate_series(1, 210) AS g(i)
) src
JOIN communication_threads thread ON thread.slug = 'demo10-thread-' || src.thread_i
JOIN users sender ON sender.slug = src.sender_slug
ON CONFLICT (slug) DO NOTHING;

INSERT INTO thread_message_files (message_id, file_id, created_at)
SELECT
  message.id,
  file.id,
  message.created_at + make_interval(hours => 1)
FROM generate_series(1, 40) AS g(i)
JOIN thread_messages message ON message.slug = 'demo10-message-' || g.i
JOIN files file ON file.slug = 'demo10-file-' || CASE
  WHEN g.i % 3 = 2 THEN (((1 + ((g.i - 1) % 60)) - 1) * 3) + 1
  WHEN g.i % 3 = 1 THEN 316 + (1 + ((g.i - 1) % 70))
  ELSE 316 + (1 + ((g.i - 1) % 200))
END
ON CONFLICT (message_id, file_id) DO NOTHING;

INSERT INTO notifications (slug, recipient_id, notification_type, title, body, subject_type, subject_id, subject_slug, is_read, read_at, created_at, updated_at)
SELECT
  'demo10-notification-' || src.i,
  src.recipient_id,
  src.notification_type_text::"NotificationType",
  src.title_text,
  src.body_text,
  src.subject_type_text,
  src.subject_id,
  src.subject_slug,
  src.is_read,
  CASE WHEN src.is_read THEN src.created_at + make_interval(days => 1) ELSE NULL END,
  src.created_at,
  CASE WHEN src.is_read THEN src.created_at + make_interval(days => 1) ELSE src.created_at END
FROM (
  SELECT
    g.i,
    recipient.id AS recipient_id,
    (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] AS notification_type_text,
    (ARRAY['Your OJT account is now active', 'Update on your correction request', 'Company verification update', 'Notice on host company status', 'Update on your company representative claim', 'Internship posting reviewed', 'Update on your internship application', 'Offer update for your application', 'External placement request update', 'Requirement document reviewed', 'Daily time record reviewed', 'Weekly accomplishment report reviewed', 'Reminder: submission deadline is near', 'New announcement for your program', 'Deployment reminder', 'Placement status changed to ended', 'Completion requirements update', 'New message in a discussion thread']::text[])[1 + ((g.i - 1) % 18)] AS title_text,
    (ARRAY['Your account is active. You may now view available host companies and submit your requirements through the OJT portal.', 'Your request to correct your name and contact email was updated by the reviewer. Please check the decision and the reason recorded on the request.', 'The verification of your company permit and registration was updated. Our OJT coordinator will message you if another document is needed.', 'Your company was placed on hold for review of its submitted documents. Please coordinate with the OJT office before accepting new applicants.', 'Your claim as company representative was updated. Please check the verification result and follow the instructions in the record.', 'Your internship posting was reviewed. Please check the comments and update the duty schedule and qualifications if needed.', 'An employer responded to your application. Please check the status and prepare for the interview schedule sent by the company.', 'An offer for your internship application was recorded. Please confirm with your adviser before you accept the deployment schedule.', 'Your request to train with an external host was reviewed. Please submit the signed training agreement once the endorsement letter is released.', 'Your adviser reviewed a submitted requirement. Please check the remarks and replace any scan that is blurry or incomplete.', 'Your daily time record was checked by your host supervisor. Please verify your hours and report any correction to your adviser.', 'Your weekly accomplishment report was reviewed. Please address the adviser comments before the next Friday submission.', 'A requirement deadline is near. Please submit the remaining endorsement letter and medical certificate through the portal.', 'A new announcement was posted for your section. Please read the schedule and venue details before the event date.', 'Your deployment details were updated. Please confirm your reporting time with your host supervisor the day before your first duty.', 'Your placement status changed to ended. Please coordinate your exit clearance and final report submission with your adviser.', 'Your completion documents were updated. Please prepare your final report and certificate requirements for adviser checking.', 'Your adviser or host supervisor replied in a discussion thread. Please read the message and reply in the same thread.']::text[])[1 + ((g.i - 1) % 18)] || ' ' || (ARRAY['Please open the record from your dashboard to see the full details.', 'If a document is missing, message your adviser in the related discussion thread.', 'Please coordinate with your host supervisor and adviser before the next scheduled submission.', 'Kindly check your submissions before the deadline stated in the notice.']::text[])[1 + (((g.i / 18) % 4))] AS body_text,
    CASE
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'announcement' THEN 'announcement'
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'new_message' THEN 'communication_thread'
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'correction_request' THEN 'account_correction_request'
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] IN ('company_verification', 'company_suspension', 'employer_claim') THEN 'company'
      ELSE 'placement'
    END AS subject_type_text,
    CASE
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'announcement' THEN announcement.id
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'new_message' THEN thread.id
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'correction_request' THEN correction.id
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] IN ('company_verification', 'company_suspension', 'employer_claim') THEN COALESCE(company.id, announcement.id)
      ELSE COALESCE(placement.id, announcement.id)
    END AS subject_id,
    CASE
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'announcement' THEN announcement.slug
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'new_message' THEN thread.slug
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] = 'correction_request' THEN correction.slug
      WHEN (ARRAY['account_activation', 'correction_request', 'company_verification', 'company_suspension', 'employer_claim', 'posting_review', 'application', 'offer', 'external_placement', 'document_review', 'time_record_review', 'weekly_report_review', 'deadline', 'announcement', 'deployment', 'termination', 'completion', 'new_message']::text[])[1 + ((g.i - 1) % 18)] IN ('company_verification', 'company_suspension', 'employer_claim') THEN COALESCE(company.slug, announcement.slug)
      ELSE COALESCE(placement.slug, announcement.slug)
    END AS subject_slug,
    g.i % 3 <> 0 AS is_read,
    timestamptz '2026-06-20 09:00:00+00' + make_interval(days => ((g.i * 2) % 130), hours => (g.i % 6)) AS created_at
  FROM generate_series(1, 179) AS g(i)
  JOIN users recipient ON recipient.slug = CASE WHEN g.i % 10 = 0 THEN 'demo10-adviser-' || (1 + ((g.i - 1) % 10)) WHEN g.i % 10 = 5 THEN 'demo10-employer-' || (1 + ((g.i - 1) % 60)) ELSE 'demo10-student-' || (1 + ((g.i - 1) % 500)) END
  JOIN announcements announcement ON announcement.slug = 'demo10-announcement-' || (1 + ((g.i - 1) % 60))
  JOIN communication_threads thread ON thread.slug = 'demo10-thread-' || (1 + ((g.i - 1) % 100))
  JOIN account_correction_requests correction ON correction.slug = 'demo10-correction-' || (1 + ((g.i - 1) % 70))
  LEFT JOIN companies company ON company.slug = 'demo10-company-' || (1 + ((g.i - 1) % 60))
  LEFT JOIN placements placement ON placement.slug = 'demo10-placement-' || (1 + ((g.i - 1) % 200))
) src
ON CONFLICT (slug) DO NOTHING;

INSERT INTO jobs (job_type, status, idempotency_key, subject_type, subject_id, subject_slug, payload, attempts, next_attempt_at, lease_expires_at, last_error, completed_at, created_at, updated_at)
SELECT
  src.job_type_text::"JobType",
  src.status_text::"JobStatus",
  'demo10-job-' || src.i,
  src.subject_type_text,
  src.subject_id,
  src.subject_slug,
  src.payload_json,
  CASE WHEN src.status_text = 'failed' THEN 3 + (src.i % 3) ELSE 1 + (src.i % 3) END,
  NULL,
  NULL,
  CASE WHEN src.status_text = 'failed' THEN 'Local demo10 job stopped in the demo database without external effects.' ELSE NULL END,
  src.created_at + make_interval(hours => 2),
  src.created_at,
  src.created_at + make_interval(hours => 2)
FROM (
  SELECT
    g.i,
    (ARRAY['email_notification', 'file_scan', 'export_generation', 'storage_reconciliation', 'retention_purge']::text[])[1 + ((g.i - 1) % 5)] AS job_type_text,
    CASE WHEN g.i % 4 = 0 THEN 'failed' ELSE 'completed' END AS status_text,
    CASE WHEN g.i % 4 = 0 THEN 'file' WHEN g.i % 4 = 1 THEN 'company' WHEN g.i % 4 = 2 THEN 'announcement' ELSE 'placement' END AS subject_type_text,
    CASE WHEN g.i % 4 = 0 THEN COALESCE(file.id, announcement.id) WHEN g.i % 4 = 1 THEN COALESCE(company.id, announcement.id) WHEN g.i % 4 = 2 THEN announcement.id ELSE COALESCE(placement.id, announcement.id) END AS subject_id,
    CASE WHEN g.i % 4 = 0 THEN COALESCE(file.slug, announcement.slug) WHEN g.i % 4 = 1 THEN COALESCE(company.slug, announcement.slug) WHEN g.i % 4 = 2 THEN announcement.slug ELSE COALESCE(placement.slug, announcement.slug) END AS subject_slug,
    CASE (ARRAY['email_notification', 'file_scan', 'export_generation', 'storage_reconciliation', 'retention_purge']::text[])[1 + ((g.i - 1) % 5)]
      WHEN 'email_notification' THEN jsonb_build_object('recipient', 'demo10.user' || g.i || '@demo.invalid', 'template', 'demo10-local-notification', 'notice', 'Local demo record only')
      WHEN 'file_scan' THEN jsonb_build_object('fileSlug', COALESCE(file.slug, announcement.slug), 'notice', 'Local demo record only')
      WHEN 'export_generation' THEN jsonb_build_object('format', 'csv', 'scope', 'demo10-local', 'notice', 'Local demo record only')
      WHEN 'storage_reconciliation' THEN jsonb_build_object('storageScope', 'demo10-local', 'notice', 'Local demo record only')
      ELSE jsonb_build_object('policy', 'demo10-local-retention', 'notice', 'Local demo record only')
    END AS payload_json,
    timestamptz '2026-06-20 10:00:00+00' + make_interval(days => ((g.i * 2) % 120), hours => (g.i % 6)) AS created_at
  FROM generate_series(1, 60) AS g(i)
  JOIN announcements announcement ON announcement.slug = 'demo10-announcement-' || (1 + ((g.i - 1) % 60))
  LEFT JOIN files file ON file.slug = 'demo10-file-' || (1201 - (1 + ((g.i - 1) % 50)))
  LEFT JOIN companies company ON company.slug = 'demo10-company-' || (1 + ((g.i - 1) % 60))
  LEFT JOIN placements placement ON placement.slug = 'demo10-placement-' || (1 + ((g.i - 1) % 200))
) src
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO policy_acceptances (user_id, terms_policy_id, privacy_policy_id, accepted_at, ip_address, user_agent, created_at)
SELECT
  usr.id,
  terms.id,
  privacy.id,
  timestamptz '2026-06-02 09:00:00+00' + make_interval(days => ((g.i * 2) % 140), hours => (g.i % 8)),
  '192.0.2.' || (1 + ((g.i * 7) % 250)),
  (ARRAY['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36']::text[])[1 + ((g.i - 1) % 3)],
  timestamptz '2026-06-02 09:00:00+00' + make_interval(days => ((g.i * 2) % 140), hours => (g.i % 8))
FROM generate_series(1, 80) AS g(i)
JOIN users usr ON usr.slug = CASE WHEN g.i % 10 = 0 THEN 'demo10-adviser-' || (1 + ((g.i - 1) % 10)) ELSE 'demo10-student-' || (1 + ((g.i - 1) % 500)) END
JOIN policy_documents terms ON terms.slug = 'terms-and-conditions-v1'
JOIN policy_documents privacy ON privacy.slug = 'data-privacy-notice-v1'
ON CONFLICT (user_id, terms_policy_id, privacy_policy_id) DO NOTHING;

INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, entity_slug, previous_values, new_values, reason, request_id, ip_address, created_at)
SELECT
  src.actor_id,
  src.actor_role_text,
  src.action_text,
  src.entity_type_text,
  src.entity_id,
  src.entity_slug,
  jsonb_build_object('status', 'previous-local-demo-value', 'source', 'demo10'),
  jsonb_build_object('status', 'recorded-local-demo-value', 'source', 'demo10'),
  src.reason_text,
  src.request_uuid,
  '192.0.2.' || (1 + ((src.i * 11) % 250)),
  src.created_at
FROM (
  SELECT
    g.i,
    actor.id AS actor_id,
    CASE g.i % 5 WHEN 0 THEN 'adviser' WHEN 1 THEN 'admin' WHEN 2 THEN 'admin' WHEN 3 THEN 'student' ELSE 'student' END AS actor_role_text,
    CASE
      WHEN g.i % 5 = 0 THEN CASE WHEN ((g.i / 5) % 2) = 0 THEN 'announcement.post' ELSE 'announcement.update' END
      WHEN g.i % 5 = 1 THEN CASE WHEN ((g.i / 5) % 2) = 0 THEN 'account_correction.review' ELSE 'account_correction.submit' END
      WHEN g.i % 5 = 2 THEN CASE WHEN ((g.i / 5) % 2) = 0 THEN 'privacy_request.decide' ELSE 'privacy_request.submit' END
      WHEN g.i % 5 = 3 THEN CASE WHEN ((g.i / 5) % 2) = 0 THEN 'thread.message' ELSE 'thread.participant.join' END
      ELSE CASE WHEN ((g.i / 5) % 2) = 0 THEN 'policy.accept' ELSE 'policy_document.version_record' END
    END AS action_text,
    CASE g.i % 5 WHEN 0 THEN 'announcement' WHEN 1 THEN 'account_correction_request' WHEN 2 THEN 'privacy_request' WHEN 3 THEN 'communication_thread' ELSE 'policy_document' END AS entity_type_text,
    CASE g.i % 5 WHEN 0 THEN announcement.id WHEN 1 THEN correction.id WHEN 2 THEN privacy.id WHEN 3 THEN thread.id ELSE CASE WHEN g.i % 2 = 0 THEN terms.id ELSE privacy_policy.id END END AS entity_id,
    CASE g.i % 5 WHEN 0 THEN announcement.slug WHEN 1 THEN correction.slug WHEN 2 THEN privacy.slug WHEN 3 THEN thread.slug ELSE CASE WHEN g.i % 2 = 0 THEN terms.slug ELSE privacy_policy.slug END END AS entity_slug,
    CASE
      WHEN g.i % 5 = 0 THEN 'Announcement reviewed and posted by the adviser for the target students.'
      WHEN g.i % 5 = 1 THEN 'Account correction reviewed against the submitted school record.'
      WHEN g.i % 5 = 2 THEN 'Privacy request handled under the school data privacy procedures.'
      WHEN g.i % 5 = 3 THEN 'Discussion continued on the submitted record by the participants.'
      ELSE 'Policy acceptance recorded for the current terms and privacy notice.'
    END AS reason_text,
    (('00000000-0000-4000-8000-' || lpad(g.i::text, 12, '0'))::uuid) AS request_uuid,
    timestamptz '2026-06-25 09:00:00+00' + make_interval(days => ((g.i * 2) % 130), hours => (g.i % 6)) AS created_at
  FROM generate_series(1, 100) AS g(i)
  JOIN users actor ON actor.slug = CASE
    WHEN g.i % 5 = 0 THEN 'demo10-adviser-' || (1 + ((g.i - 1) % 10))
    WHEN g.i % 5 IN (1, 2) THEN 'seed-admin'
    WHEN g.i % 5 = 3 THEN 'demo10-student-' || (1 + ((g.i - 1) % 500))
    ELSE 'demo10-student-' || (1 + ((g.i - 1) % 500))
  END
  JOIN announcements announcement ON announcement.slug = 'demo10-announcement-' || (1 + ((g.i - 1) % 60))
  JOIN account_correction_requests correction ON correction.slug = 'demo10-correction-' || (1 + ((g.i - 1) % 70))
  JOIN privacy_requests privacy ON privacy.slug = 'demo10-privacy-request-' || (1 + ((g.i - 1) % 60))
  JOIN communication_threads thread ON thread.slug = 'demo10-thread-' || (1 + ((g.i - 1) % 100))
  JOIN policy_documents terms ON terms.slug = 'terms-and-conditions-v1'
  JOIN policy_documents privacy_policy ON privacy_policy.slug = 'data-privacy-notice-v1'
) src
WHERE NOT EXISTS (
  SELECT 1 FROM audit_logs existing WHERE existing.request_id = src.request_uuid
)
ON CONFLICT DO NOTHING;
