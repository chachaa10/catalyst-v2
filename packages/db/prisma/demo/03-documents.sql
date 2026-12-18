INSERT INTO requirements (slug, name, instructions, scope_term_id, scope_program_id, scope_year_level, scope_section_id, stage, is_required, deadline, frequency, allowed_file_formats, version_no, is_current, status, created_by_id, updated_by_id, archived_at, archived_by_id, archive_reason, created_at, updated_at)
SELECT
  'demo10-requirement-' || g.i,
  (ARRAY['Memorandum of Agreement','Company Acceptance Letter','Endorsement Letter','Daily Time and Activity Ledger','Weekly Accomplishment Report','Supervisor Clearance Update','Performance Evaluation Form','Narrative Completion Report'])[g.i],
  (ARRAY['Submit a signed copy before deployment. Questions go to the OJT coordinator.','Upload the company acceptance letter signed by the host supervisor.','Attach the endorsed letter issued for placement deployment.','Record daily attendance and completed tasks for each workday.','Summarize accomplishments and skills developed during the week.','Ask the supervisor to confirm current duties and attendance.','Submit the completed evaluation form at the end of placement.','Write a narrative summary of the full placement experience.'])[g.i],
  term.id,
  NULL,
  NULL,
  NULL,
  ((ARRAY['pre_deployment','pre_deployment','pre_deployment','during','during','during','completion','completion'])[g.i])::"RequirementStage",
  g.i <> 6,
  term.start_date + (CASE g.i WHEN 1 THEN 14 WHEN 2 THEN 21 WHEN 3 THEN 28 WHEN 4 THEN 90 WHEN 5 THEN 90 WHEN 6 THEN 60 ELSE 120 END),
  ((ARRAY['once','once','once','daily','weekly','once','once','once'])[g.i])::"RequirementFrequency",
  (ARRAY['pdf','pdf','pdf','pdf,docx','pdf,docx','pdf','pdf','pdf,docx'])[g.i],
  1,
  TRUE,
  'active'::"RequirementStatus",
  adm.id,
  adm.id,
  NULL,
  NULL,
  NULL,
  ((term.start_date + g.i)::timestamp + interval '1 hour')::timestamptz,
  ((term.start_date + g.i)::timestamp + interval '1 hour')::timestamptz
FROM generate_series(1, 8) AS g(i)
CROSS JOIN LATERAL (SELECT id, start_date FROM academic_terms ORDER BY (status = 'active') DESC, start_date DESC, id DESC LIMIT 1) AS term
CROSS JOIN LATERAL (SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1) AS adm
ON CONFLICT DO NOTHING;

INSERT INTO requirement_templates (slug, requirement_id, file_id, version_no, uploaded_by_id, created_at)
SELECT
  'demo10-requirement-template-' || g.req_no || '-' || g2.version_no,
  r.id,
  f.id,
  g2.version_no,
  adm.id,
  ((term.start_date + g.req_no)::timestamp + interval '2 hours')::timestamptz
FROM generate_series(1, 8) AS g(req_no)
CROSS JOIN generate_series(1, 2) AS g2(version_no)
JOIN requirements r ON r.slug = 'demo10-requirement-' || g.req_no
JOIN files f ON f.slug = 'demo10-file-' || (300 + (g.req_no - 1) * 2 + g2.version_no)
CROSS JOIN LATERAL (SELECT id, start_date FROM academic_terms ORDER BY (status = 'active') DESC, start_date DESC, id DESC LIMIT 1) AS term
CROSS JOIN LATERAL (SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1) AS adm
ON CONFLICT DO NOTHING;

INSERT INTO document_submissions (slug, placement_id, requirement_id, approved_version_id, due_date, student_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT
  'demo10-submission-' || base.i,
  base.placement_id,
  r.id,
  NULL,
  base.week_monday + 6 + (base.i % 7),
  base.student_id,
  status_row.status_name,
  CASE WHEN status_row.status_name IN ('approved', 'needs_revision') THEN adv.id ELSE NULL END,
  CASE status_row.status_name
    WHEN 'approved' THEN 'Documents reviewed and approved. Keep a copy for the completion packet.'
    WHEN 'needs_revision' THEN 'Please revise the file and upload a corrected copy.'
    ELSE NULL
  END,
  ((base.week_monday::timestamp) + interval '1 day 10 hours')::timestamptz,
  CASE WHEN status_row.status_name IN ('approved', 'needs_revision') THEN ((base.week_monday::timestamp) + interval '3 days 9 hours')::timestamptz ELSE NULL END,
  ((base.week_monday::timestamp) + interval '1 day 10 hours')::timestamptz,
  CASE WHEN status_row.status_name IN ('approved', 'needs_revision') THEN ((base.week_monday::timestamp) + interval '3 days 9 hours')::timestamptz ELSE ((base.week_monday::timestamp) + interval '1 day 10 hours')::timestamptz END
FROM (
  SELECT g.i, p.id AS placement_id, p.student_id, dated.week_monday
  FROM generate_series(1, 200) AS g(i)
  JOIN placements p ON p.slug = 'demo10-placement-' || g.i
  CROSS JOIN LATERAL (
    SELECT COALESCE(p.official_start_date, p.deployed_at::date, p.confirmed_at::date, (SELECT start_date FROM academic_terms ORDER BY (status = 'active') DESC, start_date DESC, id DESC LIMIT 1)) AS base_date
  ) AS b
  CROSS JOIN LATERAL (
    SELECT CASE WHEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) < b.base_date THEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) + 7 ELSE (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) END AS week_monday
  ) AS dated
) AS base
JOIN requirements r ON r.slug = 'demo10-requirement-' || (((base.i - 1) % 8) + 1)
JOIN users adv ON adv.slug = 'demo10-adviser-' || (((base.i - 1) % 10) + 1)
CROSS JOIN LATERAL (
  SELECT ((ARRAY['submitted', 'under_review', 'approved', 'needs_revision', 'submitted'])[(base.i % 5) + 1])::"DocumentSubmissionStatus" AS status_name
) AS status_row
ON CONFLICT DO NOTHING;

INSERT INTO document_submission_versions (slug, submission_id, version_no, file_id, uploaded_by_id, submission_notes, is_current, created_at)
SELECT
  'demo10-submission-version-' || base.i || '-1',
  ds.id,
  1,
  f.id,
  base.student_id,
  (ARRAY['Initial submission for adviser review.','Uploaded the signed copy of the required document.','Submitting the document requested for deployment.','Attached the latest copy for review.','Submission complete. Please check the file details.'])[(base.i % 5) + 1],
  TRUE,
  ds.submitted_at
FROM (
  SELECT g.i, p.student_id
  FROM generate_series(1, 200) AS g(i)
  JOIN placements p ON p.slug = 'demo10-placement-' || g.i
) AS base
JOIN document_submissions ds ON ds.slug = 'demo10-submission-' || base.i
JOIN files f ON f.slug = 'demo10-file-' || (316 + base.i)
ON CONFLICT DO NOTHING;

UPDATE document_submissions ds
SET approved_version_id = v.id,
    updated_at = COALESCE(ds.reviewed_at, ds.updated_at)
FROM document_submission_versions v
WHERE ds.slug ~ '^demo10-submission-[0-9]+$'
  AND ds.status = 'approved'
  AND v.slug = 'demo10-submission-version-' || regexp_replace(ds.slug, '^demo10-submission-', '') || '-1';

INSERT INTO daily_journals (slug, placement_id, student_id, journal_date, accomplishments, skills_developed, concerns, status, created_at, updated_at, deleted_at, deleted_by_id)
SELECT
  'demo10-journal-' || base.i || '-' || g.day_no,
  base.placement_id,
  base.student_id,
  base.week_monday + (g.day_no - 1),
  CASE g.day_no
    WHEN 1 THEN 'On Monday at ' || base.company_name || ', in my role as ' || base.position_title || ', I ' || assignment.task_text || '.'
    WHEN 2 THEN 'On Tuesday at ' || base.company_name || ', I ' || assignment.task_text || '.'
    WHEN 3 THEN 'On Wednesday at ' || base.company_name || ', I ' || assignment.task_text || '.'
    ELSE 'On Thursday at ' || base.company_name || ', I ' || assignment.task_text || '.'
  END,
  assignment.skill_text,
  CASE WHEN (base.i + g.day_no) % 5 = 0 THEN 'No major issues encountered during the shift.' WHEN (base.i + g.day_no) % 7 = 0 THEN 'Waiting for final instructions on one assigned document.' ELSE NULL END,
  (CASE WHEN g.day_no = 4 AND base.i % 3 = 0 THEN 'draft' ELSE 'saved' END)::"JournalStatus",
  ((base.week_monday + (g.day_no - 1))::timestamp + interval '18 hours')::timestamptz,
  ((base.week_monday + (g.day_no - 1))::timestamp + interval '18 hours')::timestamptz,
  NULL,
  NULL
FROM (
  SELECT g.i, p.id AS placement_id, p.student_id, dated.week_monday, p.position_title,
    btrim(regexp_replace(c.registered_name, '\s+\d+$', '')) AS company_name,
    COALESCE(array_position(ARRAY['Accounting Intern','Office Operations Intern','Human Resources Intern','Data Encoding Assistant','Customer Service Assistant','Inventory Assistant','Finance Support Intern','Marketing Assistant','Records Management Intern','Payroll Assistant','Procurement Support Intern','Quality Assurance Assistant','Technical Support Intern','Reception Assistant','Business Administration Intern'], p.position_title), 2) AS title_idx
  FROM generate_series(1, 200) AS g(i)
  JOIN placements p ON p.slug = 'demo10-placement-' || g.i
  JOIN companies c ON c.id = p.company_id
  CROSS JOIN LATERAL (
    SELECT COALESCE(p.official_start_date, p.deployed_at::date, p.confirmed_at::date, (SELECT start_date FROM academic_terms ORDER BY (status = 'active') DESC, start_date DESC, id DESC LIMIT 1)) AS base_date
  ) AS b
  CROSS JOIN LATERAL (
    SELECT CASE WHEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) < b.base_date THEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) + 7 ELSE (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) END AS week_monday
  ) AS dated
) AS base
CROSS JOIN generate_series(1, 4) AS g(day_no)
CROSS JOIN LATERAL (
  SELECT
    (ARRAY[
      ARRAY['matched paid supplier invoices with disbursement vouchers and checked the totals before filing','encoded daily collections in a spreadsheet and flagged entries with missing invoice numbers','prepared a petty cash replenishment summary with supporting receipts for the senior accountant','sorted the accounts payable folder and listed checks still awaiting release to suppliers'],
      ARRAY['received the outgoing mail log and routed signed memos to the proper section heads','updated the office supplies monitoring sheet and prepared a request for bond paper and ink cartridges','coordinated the meeting room booking and prepared the attendance sheet and projector for the session','filed returned job order forms and confirmed that copies had reached the concerned sections'],
      ARRAY['sorted application folders alphabetically and checked each set of papers against the hiring checklist','encoded attendance summaries and leave credits of employees in the HR spreadsheet','helped prepare orientation packets with ID forms and company policy handouts for new hires','prepared reminders for staff members who still lacked signed clearance forms'],
      ARRAY['encoded beneficiary survey forms from the barangay into a spreadsheet and double-checked identification numbers','validated encoded names against the source forms and corrected misspelled entries before submission','sorted scanned receipts by date and encoded the amounts in the monthly summary sheet','backed up the encoded files in the shared folder and reported rows with missing fields to the supervisor'],
      ARRAY['greeted walk-in clients at the help desk and directed them to the proper counters','answered hotline inquiries on requirements and schedules and wrote the answers in the inquiry log','logged complaints in the feedback notebook and endorsed unresolved cases to the supervisor','helped clients complete service request forms and checked that their identification card photocopies were attached'],
      ARRAY['counted fast-moving items on the warehouse shelves and compared the actual counts with the inventory list','tagged newly delivered boxes and recorded their stock numbers in the inventory sheet','helped prepare items for dispatch and checked quantities against the pull-out list','segregated items with damaged packaging and reported them to the supervisor for checking'],
      ARRAY['encoded daily cash receipts and matched the deposits with the collection reports','checked reimbursement claims against attached receipts and listed the incomplete requirements','prepared an aged list of unpaid billings and endorsed it to the collections staff','filed bank deposit slips and updated the tracker shared with the accounting section'],
      ARRAY['took product photos for the company page and drafted captions for supervisor approval','logged online inquiries in the tracker and tagged follow-ups for the sales team','helped prepare price list flyers and bundled promotional materials for local distributors','updated the inquiry tracker and summarized the questions customers asked most often'],
      ARRAY['inventoried archived folders by year and labelled the boxes stored in the records room','scanned signed contracts and named the files following the office naming format','retrieved requested client folders and recorded the release in the borrow slip register','checked originals against photocopies and pulled out duplicates for disposal approval'],
      ARRAY['encoded daily time records of employees and flagged missing time-in entries for verification','matched overtime slips with approved schedules and recomputed the rendered hours','prepared the payroll summary sheet and checked deductions for lateness and undertime','sorted payslip copies by department and endorsed discrepancies to the payroll in-charge'],
      ARRAY['encoded purchase requests from departments and matched them with canvassed supplier quotations','called suppliers to confirm delivery schedules for office supplies and noted their commitments in the tracker','prepared the receiving summary for delivered items and checked quantities against purchase orders','filed supplier invoices by delivery date and monitored pending deliveries in the procurement tracker'],
      ARRAY['inspected packed goods against the quality checklist and marked items with torn labels','recorded defects found during sampling and kept sample photos for the inspection report','checked expiry dates in the dispatch area and segregated items nearing expiry','prepared the inspection summary and endorsed recurring defects to the line supervisor'],
      ARRAY['logged help desk tickets and set up a desktop computer with monitor and peripherals for a new employee','cleared a printer queue problem and replaced the toner cartridge under the guidance of the IT officer','updated the inventory of serviceable laptops and tagged units scheduled for repair','tested internet connections in the training room and reported faulty network ports'],
      ARRAY['welcomed visitors, issued visitor slips, and notified employees of their appointments','answered incoming calls and transferred them to the proper departments','received deliveries, checked them against the purchase orders, and endorsed them to the receiving staff','updated the gate logbook and prepared the daily visitor summary for the admin officer'],
      ARRAY['prepared the minutes of the coordination meeting and encoded the action items assigned to each section','consolidated weekly sales reports from branches into a summary workbook for the manager','drafted formal letters to the barangay hall about venue permits for scheduled activities','updated the project tracker and followed up pending signatories on purchase requests']
    ])[base.title_idx][g.day_no] AS task_text,
    (ARRAY[
      ARRAY['Voucher and invoice matching','Spreadsheet encoding and validation','Petty cash documentation','Accounts payable filing and follow-up'],
      ARRAY['Mail routing and memo handling','Office supplies monitoring','Meeting room preparation','Job order filing and follow-through'],
      ARRAY['Applicant folder sorting and checklist checking','Attendance and leave credit encoding','Orientation packet preparation','Confidential employee record handling'],
      ARRAY['Accurate data encoding from source forms','Name and figure validation','Receipt sorting and amount encoding','File backup and missing data reporting'],
      ARRAY['Client greeting and counter assistance','Hotline inquiry handling','Complaint logging and endorsement','Service form assistance and checking'],
      ARRAY['Physical stock counting','Inventory sheet encoding','Dispatch quantity checking','Damage segregation and reporting'],
      ARRAY['Cash receipt encoding and matching','Reimbursement document checking','Unpaid billing follow-up','Deposit slip filing and tracker updating'],
      ARRAY['Product photo and caption preparation','Online inquiry logging','Promotional material bundling','Inquiry summary preparation'],
      ARRAY['Archive inventory and labelling','Contract scanning and file naming','Folder retrieval and release logging','Duplicate checking against originals'],
      ARRAY['Daily time record encoding','Overtime slip verification','Payroll deduction checking','Payslip sorting and discrepancy endorsement'],
      ARRAY['Purchase request encoding','Supplier delivery follow-up','Receiving summary preparation','Supplier invoice filing and monitoring'],
      ARRAY['Checklist inspection of packed goods','Defect recording and photo documentation','Expiry date monitoring','Inspection summary preparation'],
      ARRAY['Ticket logging and workstation setup','Printer troubleshooting','Laptop inventory updating','Network connection testing'],
      ARRAY['Visitor welcoming and slip issuance','Call answering and transfer','Delivery receiving and checking','Gate logbook and visitor summary updating'],
      ARRAY['Meeting minutes and action item encoding','Branch report consolidation','Formal letter drafting','Project tracking and signatory follow-up']
    ])[base.title_idx][g.day_no] AS skill_text
) AS assignment
WHERE g.day_no <= CASE WHEN base.i % 4 = 0 THEN 3 ELSE 4 END
ON CONFLICT DO NOTHING;

INSERT INTO time_records (slug, placement_id, student_id, journal_id, work_date, time_in, time_out, break_minutes, rendered_minutes, supporting_evidence_file_id, status, reviewed_by_id, review_reason, revision_of_id, submitted_at, reviewed_at, created_at, updated_at)
SELECT
  'demo10-time-record-' || base.i || '-' || g.day_no,
  base.placement_id,
  base.student_id,
  j.id,
  j.journal_date,
  timed.time_in_at,
  timed.time_in_at + (timed.total_minutes * interval '1 minute'),
  timed.break_mins,
  CASE WHEN timed.status_name = 'draft' THEN NULL ELSE timed.total_minutes - timed.break_mins END,
  f.id,
  timed.status_name,
  CASE WHEN timed.status_name IN ('approved', 'needs_revision', 'rejected') THEN adv.id ELSE NULL END,
  CASE timed.status_name
    WHEN 'needs_revision' THEN 'Please correct the time entry and resubmit.'
    WHEN 'rejected' THEN 'Entry does not match the duty schedule for this date.'
    ELSE NULL
  END,
  NULL,
  CASE WHEN timed.status_name = 'draft' THEN NULL ELSE timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '1 hour' END,
  CASE WHEN timed.status_name IN ('approved', 'needs_revision', 'rejected') THEN timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '1 day' ELSE NULL END,
  timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '30 minutes',
  CASE
    WHEN timed.status_name IN ('approved', 'needs_revision', 'rejected') THEN timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '1 day'
    WHEN timed.status_name = 'draft' THEN timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '30 minutes'
    ELSE timed.time_in_at + (timed.total_minutes * interval '1 minute') + interval '1 hour'
  END
FROM (
  SELECT g.i, p.id AS placement_id, p.student_id
  FROM generate_series(1, 200) AS g(i)
  JOIN placements p ON p.slug = 'demo10-placement-' || g.i
) AS base
CROSS JOIN generate_series(1, 4) AS g(day_no)
JOIN daily_journals j ON j.slug = 'demo10-journal-' || base.i || '-' || g.day_no
JOIN users adv ON adv.slug = 'demo10-adviser-' || (((base.i - 1) % 10) + 1)
LEFT JOIN files f ON g.day_no = 1 AND base.i % 8 = 4 AND f.slug = 'demo10-file-' || (316 + base.i)
CROSS JOIN LATERAL (
  SELECT
    ((ARRAY['approved', 'submitted', 'draft', 'needs_revision', 'approved', 'rejected'])[((base.i + g.day_no) % 6) + 1])::"TimeRecordStatus" AS status_name,
    (ARRAY[30, 45, 60, 30, 45, 60])[((base.i + g.day_no) % 6) + 1] AS break_mins,
    450 + (((base.i + g.day_no) % 4) * 30) AS total_minutes,
    (((j.journal_date)::timestamp) + interval '8 hours' + ((base.i % 2) * interval '30 minutes') + ((g.day_no - 1) * interval '15 minutes'))::timestamptz AS time_in_at
) AS timed
WHERE g.day_no <= CASE WHEN base.i % 4 = 0 THEN 3 ELSE 4 END
ON CONFLICT DO NOTHING;

INSERT INTO weekly_reports (slug, placement_id, student_id, week_start_date, week_end_date, summary, skills_developed, supporting_file_id, status, reviewed_by_id, review_feedback, submitted_at, reviewed_at, created_at, updated_at)
SELECT
  'demo10-weekly-report-' || base.i,
  base.placement_id,
  base.student_id,
  base.week_monday,
  base.week_monday + 6,
  'This week at ' || base.company_name || ', in my role as ' || base.position_title || ', I ' || weekly_content.summary_text || '.',
  weekly_content.skills_text,
  f.id,
  status_row.status_name,
  CASE WHEN status_row.status_name IN ('approved', 'needs_revision', 'rejected') THEN adv.id ELSE NULL END,
  CASE status_row.status_name
    WHEN 'approved' THEN 'Weekly report reviewed and approved.'
    WHEN 'needs_revision' THEN 'Please add specific outputs and resubmit the report.'
    WHEN 'rejected' THEN 'Report does not cover the duties performed this week.'
    ELSE NULL
  END,
  CASE WHEN status_row.status_name = 'draft' THEN NULL ELSE ((base.week_monday::timestamp) + interval '7 days 9 hours')::timestamptz END,
  CASE WHEN status_row.status_name IN ('approved', 'needs_revision', 'rejected') THEN ((base.week_monday::timestamp) + interval '8 days 9 hours')::timestamptz ELSE NULL END,
  ((base.week_monday::timestamp) + interval '6 days 18 hours')::timestamptz,
  CASE
    WHEN status_row.status_name IN ('approved', 'needs_revision', 'rejected') THEN ((base.week_monday::timestamp) + interval '8 days 9 hours')::timestamptz
    WHEN status_row.status_name = 'draft' THEN ((base.week_monday::timestamp) + interval '6 days 18 hours')::timestamptz
    ELSE ((base.week_monday::timestamp) + interval '7 days 9 hours')::timestamptz
  END
FROM (
  SELECT g.i, p.id AS placement_id, p.student_id, dated.week_monday, p.position_title,
    btrim(regexp_replace(c.registered_name, '\s+\d+$', '')) AS company_name,
    COALESCE(array_position(ARRAY['Accounting Intern','Office Operations Intern','Human Resources Intern','Data Encoding Assistant','Customer Service Assistant','Inventory Assistant','Finance Support Intern','Marketing Assistant','Records Management Intern','Payroll Assistant','Procurement Support Intern','Quality Assurance Assistant','Technical Support Intern','Reception Assistant','Business Administration Intern'], p.position_title), 2) AS title_idx
  FROM generate_series(1, 200) AS g(i)
  JOIN placements p ON p.slug = 'demo10-placement-' || g.i
  JOIN companies c ON c.id = p.company_id
  CROSS JOIN LATERAL (
    SELECT COALESCE(p.official_start_date, p.deployed_at::date, p.confirmed_at::date, (SELECT start_date FROM academic_terms ORDER BY (status = 'active') DESC, start_date DESC, id DESC LIMIT 1)) AS base_date
  ) AS b
  CROSS JOIN LATERAL (
    SELECT CASE WHEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) < b.base_date THEN (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) + 7 ELSE (b.base_date - ((EXTRACT(DOW FROM b.base_date)::int + 6) % 7)) END AS week_monday
  ) AS dated
) AS base
JOIN users adv ON adv.slug = 'demo10-adviser-' || (((base.i - 1) % 10) + 1)
CROSS JOIN LATERAL (
  SELECT
    (ARRAY[
      'matched invoices with vouchers, encoded daily collections, summarized petty cash receipts, and listed checks awaiting release for the senior accountant',
      'routed signed memos to section heads, updated the office supplies monitoring sheet, prepared the meeting room and attendance sheet, and filed returned job order forms',
      'sorted application folders, encoded attendance and leave credits, prepared orientation packets, and followed up on incomplete clearance forms',
      'encoded barangay survey forms, validated names and figures against source documents, sorted receipts by date, and backed up the finished files',
      'greeted walk-in clients, answered hotline inquiries, logged complaints for endorsement, and assisted clients in completing request forms',
      'counted shelf stock, tagged and encoded newly delivered items, checked dispatch quantities, and segregated damaged items for supervisor checking',
      'encoded cash receipts, checked reimbursement documents, prepared the list of unpaid billings, and filed deposit slips in the shared tracker',
      'prepared product photos and captions, logged online inquiries, bundled flyers for distributors, and summarized frequent customer questions',
      'inventoried archived folders, scanned contracts, retrieved client folders through the borrow slip register, and segregated duplicate photocopies',
      'encoded daily time records, verified overtime against approved schedules, checked payroll deductions, and endorsed payslip discrepancies for correction',
      'encoded purchase requests, verified supplier quotations, confirmed delivery schedules, checked received items, and monitored pending deliveries',
      'inspected packed goods, documented sampling defects with photos, segregated near-expiry items, and endorsed recurring defects to the line supervisor',
      'logged help desk tickets, set up a workstation for a new employee, fixed a printer queue problem, updated the laptop inventory, and tested training room connections',
      'welcomed and logged visitors, answered and transferred calls, received checked deliveries, and prepared the daily visitor summary',
      'prepared meeting minutes, consolidated branch sales reports, drafted barangay correspondence, and followed up pending signatories on purchase requests'
    ])[base.title_idx] AS summary_text,
    (ARRAY[
      'Voucher and invoice matching, spreadsheet encoding and validation, petty cash documentation, and accounts payable filing',
      'Mail routing and memo handling, office supplies monitoring, meeting preparation, and job order filing',
      'Applicant document checking, attendance and leave encoding, orientation preparation, and confidential record handling',
      'Accurate data encoding, form validation, receipt sorting, and file backup with error reporting',
      'Client assistance, hotline inquiry handling, complaint endorsement, and service form checking',
      'Stock counting, inventory encoding, dispatch checking, and damage reporting',
      'Cash receipt matching, reimbursement checking, billing follow-up, and deposit record filing',
      'Product photo preparation, online inquiry logging, promotional material bundling, and inquiry summary preparation',
      'Archive inventory, contract scanning, retrieval logging, and duplicate record checking',
      'Daily time record encoding, overtime verification, payroll deduction checking, and payslip discrepancy follow-up',
      'Purchase request encoding, supplier follow-up, receiving verification, and pending delivery monitoring',
      'Checklist inspection, defect documentation, expiry monitoring, and inspection reporting',
      'Ticket logging, workstation setup, printer troubleshooting, and laptop inventory updating',
      'Visitor reception, call handling, delivery checking, and gate logbook updating',
      'Meeting documentation, branch report consolidation, formal letter drafting, and project follow-up'
    ])[base.title_idx] AS skills_text
) AS weekly_content
LEFT JOIN files f ON f.slug = 'demo10-file-' || CASE WHEN base.i % 8 = 5 THEN 316 + base.i ELSE 517 + ((base.i - 1) - ((base.i + 3) / 8)) END
CROSS JOIN LATERAL (
  SELECT ((ARRAY['draft', 'submitted', 'approved', 'needs_revision', 'rejected'])[(base.i % 5) + 1])::"WeeklyReportStatus" AS status_name
) AS status_row
ON CONFLICT DO NOTHING;
