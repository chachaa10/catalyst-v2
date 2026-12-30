INSERT INTO companies (slug, registered_name, industry, description, address, contact_email, contact_phone, website, registration_number, logo_file_id, employer_user_id, merged_into_id, source, submitted_by_id, status, status_reason, verified_by_id, verified_at, suspended_at, archived_at, archived_by_id, archive_reason, record_version, institution_id, created_at, updated_at)
SELECT
  'demo10-company-' || gs.i,
  (ARRAY['Bayanihan Accounting Services','Lakeside Retail Group','Metroline Freight Services','Sierra Food Solutions','Harborview Trading','Greenfield Outsource Partners','PrimeCare Clinics','Northgate Construction','Bluepeak Software','Sunrise Hospitality Group','Valley Agro Processing','Centralmind Business Consulting','Tamarind Bookkeeping Services','San Roque Retail Cooperative','Riverbend Freight Lines','Kalayaan Food Processing','Pacific Gate Trading Corporation','Mabuhay Office Support Services','Lifeline Diagnostic Clinics','Solidrock Builders and Construction','NarraTech Systems','Casa Verde Hospitality Partners','Golden Harvest Agri-Processing','Pathfinder Management Consulting','TrueNorth Accounting and Tax Services','Evermart Retail Corporation','TransUnited Logistics Services','FreshFields Food Manufacturing','OrientPeak Trading Corporation','ProServe Administrative Partners','Wellspring Medical Clinics','Keystone Builders Corporation','Dataforge Systems Inc.','Palm Coast Hospitality Group','TerraGrow Agricultural Corporation','Summit Advisory Consulting','Ledgerline Accounting Services','CityMart Retail Group','SwiftHaul Freight Corporation','HarvestBest Food Processing Inc.','Blueharbor Trading Company','OfficeWorks Support Services','CareBridge Health Services','PrimeBuild Construction Corporation','SoftPeak Technologies','Bay Breeze Hotel Group','RiverValley Agro Industries','ClearPath Advisory Services','AccountHub Accounting Partners','MetroGrocery Retail Corporation','NorthPort Cargo Lines','GoldenGrain Food Solutions','SunGate Trading Corporation','PrimeStaff Support Partners','VitaCare Clinics and Diagnostics','Formwork Builders Corporation','CodeNarra Software Solutions','CoralBay Resorts Inc.','Sunny Acres Agriculture Corporation','InsightWorks Management Consulting'])[gs.i],
  (ARRAY['Accounting','Retail and Wholesale','Logistics','Food Processing','Trading','Business Services','Healthcare','Construction','Information Technology','Hospitality','Agriculture','Consulting'])[((gs.i - 1) % 12) + 1],
  (ARRAY['Provides bookkeeping, payroll processing, and tax filing support to small and mid-sized businesses in Bulacan.','Operates neighborhood retail stores and wholesale distribution for household goods across nearby towns.','Offers provincial freight, warehousing, and delivery coordination for commercial shipments.','Processes packaged food products and supplies local grocers and food service buyers.','Trades building supplies, packaged goods, and consumer products to retailers in Central Luzon.','Supplies administrative, records, and back-office support services to local companies.','Runs outpatient clinics and laboratory services for patients in surrounding communities.','Undertakes residential and commercial construction projects and site supervision work.','Provides software support, computer maintenance, and information systems services to local firms.','Operates hotels, restaurants, and event venues serving travelers and local gatherings.','Buys, processes, and distributes farm produce from growers in Bulacan and nearby provinces.','Advises small businesses on operations, finance, human resources, and business planning.'])[((gs.i - 1) % 12) + 1],
  (ARRAY['123 Rizal Street','45 Mabini Avenue','78 Del Pilar Street','210 Aguinaldo Highway','9 Bonifacio Drive','56 Quezon Avenue'])[((gs.i - 1) % 6) + 1] || ', ' || (ARRAY['San Jose del Monte, Bulacan','Meycauayan, Bulacan','Marilao, Bulacan','Bocaue, Bulacan','Malolos, Bulacan','Santa Maria, Bulacan'])[((gs.i - 1) % 6) + 1],
  'contact-company' || gs.i || '@demo.invalid',
  '0917 555 01' || LPAD((10 + (gs.i % 89))::text, 2, '0'),
  CASE WHEN gs.i % 3 = 0 THEN 'https://demo10-company-' || gs.i || '.demo.invalid' ELSE NULL END,
  CASE WHEN company_status IN ('draft','rejected') THEN NULL ELSE 'DEMO10-REG-' || gs.i END,
  logo.id,
  employer.id,
  merged.id,
  CASE WHEN gs.i % 5 = 0 THEN 'student_submitted'::"CompanySource" ELSE 'employer_registered'::"CompanySource" END,
  CASE WHEN gs.i % 5 = 0 THEN student_submitter.id ELSE employer.id END,
  company_status,
  CASE
    WHEN company_status = 'pending_verification' THEN 'Registration documents are awaiting review.'
    WHEN company_status = 'needs_revision' THEN 'Registered name and contact details need revision.'
    WHEN company_status = 'rejected' THEN 'Submitted registration could not be verified.'
    WHEN company_status = 'suspended' THEN 'Company is suspended pending review of placement records.'
    WHEN company_status = 'archived' THEN 'Company record was archived after merging operations.'
    ELSE NULL
  END,
  CASE WHEN gs.i <= 40 THEN admin.id ELSE NULL END,
  CASE WHEN gs.i <= 40 THEN TIMESTAMP WITH TIME ZONE '2026-07-20 09:00:00+08' + ((gs.i % 10) * interval '1 day') ELSE NULL END,
  CASE WHEN gs.i IN (46, 54) THEN TIMESTAMP WITH TIME ZONE '2026-09-10 09:00:00+08' + ((gs.i % 7) * interval '1 day') ELSE NULL END,
  CASE WHEN gs.i IN (48, 55) THEN TIMESTAMP WITH TIME ZONE '2026-08-25 09:00:00+08' + ((gs.i % 5) * interval '1 day') ELSE NULL END,
  CASE WHEN gs.i IN (48, 55) THEN admin.id ELSE NULL END,
  CASE WHEN gs.i IN (48, 55) THEN 'Merged into an active company record.' ELSE NULL END,
  1 + (gs.i % 3),
  term.institution_id,
  TIMESTAMP WITH TIME ZONE '2026-07-01 09:00:00+08' + ((gs.i % 20) * interval '1 day') + ((gs.i % 8) * interval '1 hour'),
  TIMESTAMP WITH TIME ZONE '2026-08-15 09:00:00+08' + ((gs.i % 20) * interval '1 day') + ((gs.i % 8) * interval '1 hour')
FROM generate_series(1, 60) AS gs(i)
JOIN (
  SELECT
    gs2.i,
    CASE
      WHEN gs2.i <= 40 THEN 'verified'::"CompanyStatus"
      WHEN gs2.i IN (41, 42, 49, 52, 59) THEN 'pending_verification'::"CompanyStatus"
      WHEN gs2.i IN (43, 50, 57) THEN 'needs_revision'::"CompanyStatus"
      WHEN gs2.i IN (44, 51, 58) THEN 'draft'::"CompanyStatus"
      WHEN gs2.i IN (45, 53, 60) THEN 'rejected'::"CompanyStatus"
      WHEN gs2.i IN (46, 54) THEN 'suspended'::"CompanyStatus"
      WHEN gs2.i IN (47, 56) THEN 'inactive'::"CompanyStatus"
      ELSE 'archived'::"CompanyStatus"
    END AS company_status
  FROM generate_series(1, 60) AS gs2(i)
) AS status_src ON status_src.i = gs.i
JOIN academic_terms term ON term.id = (
  SELECT t.id FROM academic_terms t
  WHERE t.status = 'active' AND t.archived_at IS NULL
  ORDER BY t.start_date DESC, t.id DESC
  LIMIT 1
)
JOIN users employer ON employer.slug = 'demo10-employer-' || gs.i
JOIN users admin ON admin.slug = 'seed-admin'
LEFT JOIN users student_submitter ON student_submitter.slug = 'demo10-student-' || gs.i
LEFT JOIN files logo ON logo.slug = CASE WHEN gs.i % 2 = 0 THEN 'demo10-file-' || gs.i ELSE NULL END
LEFT JOIN companies merged ON merged.slug = CASE WHEN gs.i = 48 THEN 'demo10-company-1' WHEN gs.i = 55 THEN 'demo10-company-2' ELSE NULL END
ON CONFLICT DO NOTHING;

INSERT INTO company_representatives (slug, company_id, user_id, full_name, email, phone_number, job_title, is_authorized_representative, status, valid_from, valid_to, created_at, updated_at)
SELECT
  'demo10-company-' || c.company_i || '-representative-' || r.rep_i,
  company.id,
  CASE WHEN r.rep_i = 1 THEN employer.id ELSE NULL END,
  (ARRAY['Maria','Juan','Ana','Jose','Rosa','Carlo','Liza','Ramon','Karen','Paolo','Grace','Miguel'])[((c.company_i + r.rep_i - 2) % 12) + 1] || ' ' || (ARRAY['Santos','Reyes','Garcia','Mendoza','Torres','Flores','Ramos','Aquino','Navarro','Salazar','Mercado','Aguilar'])[((c.company_i * 2 + r.rep_i) % 12) + 1],
  'representative-' || (((c.company_i - 1) * 2) + r.rep_i) || '@demo.invalid',
  '0918 555 02' || LPAD((10 + (((c.company_i * 2 + r.rep_i) % 89)))::text, 2, '0'),
  (ARRAY['Human Resources Manager','Operations Manager','Internship Coordinator','Office Administrator','Training Supervisor'])[((c.company_i + r.rep_i) % 5) + 1],
  r.rep_i = 1 OR (r.rep_i = 2 AND c.company_i % 7 = 0),
  CASE WHEN r.rep_i = 2 AND c.company_i % 4 = 0 THEN 'replaced'::"RepresentativeStatus" ELSE 'active'::"RepresentativeStatus" END,
  TIMESTAMP WITH TIME ZONE '2026-07-05 09:00:00+08' + ((c.company_i % 15) * interval '1 day'),
  CASE WHEN r.rep_i = 2 AND c.company_i % 4 = 0 THEN TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08' ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-07-05 09:00:00+08' + ((c.company_i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-20 09:00:00+08' + ((c.company_i % 15) * interval '1 day')
FROM generate_series(1, 60) AS c(company_i)
CROSS JOIN generate_series(1, 2) AS r(rep_i)
JOIN companies company ON company.slug = 'demo10-company-' || c.company_i
LEFT JOIN users employer ON employer.slug = 'demo10-employer-' || c.company_i
ON CONFLICT DO NOTHING;

INSERT INTO company_documents (slug, company_id, file_id, document_type, version_no, status, review_feedback, created_at, updated_at)
SELECT
  'demo10-company-' || c.company_i || '-document-' || d.doc_i,
  company.id,
  file.id,
  CASE
    WHEN d.doc_i = 1 THEN 'business_permit'::"CompanyDocumentType"
    WHEN d.doc_i = 2 THEN 'registration'::"CompanyDocumentType"
    WHEN c.company_i % 5 = 0 THEN 'proof_of_authority'::"CompanyDocumentType"
    ELSE 'tax_id'::"CompanyDocumentType"
  END,
  1 + (CASE WHEN c.company_i % 11 = 0 AND d.doc_i = 3 THEN 1 ELSE 0 END),
  CASE
    WHEN c.company_i <= 40 THEN 'accepted'::"CompanyDocumentStatus"
    WHEN (c.company_i + d.doc_i) % 4 = 0 THEN 'submitted'::"CompanyDocumentStatus"
    WHEN (c.company_i + d.doc_i) % 4 = 1 THEN 'accepted'::"CompanyDocumentStatus"
    WHEN (c.company_i + d.doc_i) % 4 = 2 THEN 'rejected'::"CompanyDocumentStatus"
    ELSE 'superseded'::"CompanyDocumentStatus"
  END,
  CASE
    WHEN c.company_i > 40 AND (c.company_i + d.doc_i) % 4 = 2 THEN 'Document copy is unreadable. Upload a clearer copy.'
    WHEN c.company_i > 40 AND (c.company_i + d.doc_i) % 4 = 3 THEN 'Superseded by a newer document version.'
    ELSE NULL
  END,
  TIMESTAMP WITH TIME ZONE '2026-07-08 09:00:00+08' + (((c.company_i + d.doc_i) % 20) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-22 09:00:00+08' + (((c.company_i + d.doc_i) % 20) * interval '1 day')
FROM generate_series(1, 60) AS c(company_i)
CROSS JOIN generate_series(1, 3) AS d(doc_i)
JOIN companies company ON company.slug = 'demo10-company-' || c.company_i
JOIN files file ON file.slug = 'demo10-file-' || (((c.company_i - 1) * 3) + d.doc_i)
ON CONFLICT DO NOTHING;

INSERT INTO company_verification_reviews (slug, company_id, reviewer_id, decision, reason, previous_status, new_status, created_at)
SELECT
  'demo10-company-' || c.i || '-verification-review-1',
  company.id,
  admin.id,
  decision_data.decision,
  decision_data.reason,
  decision_data.previous_status,
  decision_data.new_status,
  TIMESTAMP WITH TIME ZONE '2026-07-25 09:00:00+08' + ((c.i % 18) * interval '1 day')
FROM generate_series(1, 60) AS c(i)
JOIN companies company ON company.slug = 'demo10-company-' || c.i
JOIN users admin ON admin.slug = 'seed-admin'
JOIN LATERAL (
  SELECT
    CASE
      WHEN c.i <= 40 THEN 'approved'::"VerificationDecision"
      WHEN c.i IN (44, 51, 58) THEN 'revision_requested'::"VerificationDecision"
      WHEN c.i IN (46, 54, 47, 56) THEN 'suspended'::"VerificationDecision"
      WHEN c.i IN (45, 53, 60) THEN 'rejected'::"VerificationDecision"
      ELSE 'revision_requested'::"VerificationDecision"
    END AS decision,
    CASE
      WHEN c.i <= 40 THEN 'Registration verified against submitted documents.'
      WHEN c.i IN (45, 53, 60) THEN 'Registration could not be verified from the submitted documents.'
      WHEN c.i IN (46, 54) THEN 'Company suspended pending review of placement records.'
      ELSE 'Please revise the company details and upload clearer documents.'
    END AS reason,
    CASE WHEN c.i <= 40 THEN 'pending_verification' ELSE 'draft' END AS previous_status,
    CASE
      WHEN c.i <= 40 THEN 'verified'
      WHEN c.i IN (45, 53, 60) THEN 'rejected'
      WHEN c.i IN (46, 54) THEN 'suspended'
      WHEN c.i IN (47, 56) THEN 'inactive'
      WHEN c.i IN (41, 42, 49, 52, 59) THEN 'pending_verification'
      WHEN c.i IN (43, 50, 57) THEN 'needs_revision'
      ELSE 'pending_verification'
    END AS new_status
) AS decision_data ON true
ON CONFLICT DO NOTHING;

INSERT INTO employer_claims (slug, company_id, claimant_id, proof_file_id, claim_reason, status, reviewer_id, review_reason, decided_at, created_at, updated_at)
SELECT
  'demo10-employer-claim-' || gs.i,
  company.id,
  claimant.id,
  file.id,
  (ARRAY['I manage this company and need employer access for internship postings.','Staff changes require a new authorized employer account.','The company registered through a partner office and now needs direct access.','I represent this company and will supervise student interns.'])[((gs.i - 1) % 4) + 1],
  claim_status.status,
  CASE WHEN claim_status.status = 'pending' THEN NULL ELSE admin.id END,
  CASE
    WHEN claim_status.status = 'approved' THEN 'Proof of authority accepted.'
    WHEN claim_status.status = 'needs_revision' THEN 'Proof of authority copy needs revision.'
    WHEN claim_status.status = 'rejected' THEN 'Proof of authority was not sufficient.'
    WHEN claim_status.status = 'cancelled' THEN 'Claim was cancelled by the claimant.'
    ELSE NULL
  END,
  CASE WHEN claim_status.status = 'pending' THEN NULL ELSE TIMESTAMP WITH TIME ZONE '2026-08-28 09:00:00+08' + ((gs.i % 12) * interval '1 day') END,
  TIMESTAMP WITH TIME ZONE '2026-08-10 09:00:00+08' + ((gs.i % 18) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-09-05 09:00:00+08' + ((gs.i % 18) * interval '1 day')
FROM generate_series(1, 30) AS gs(i)
JOIN (
  SELECT gs3.i, (ARRAY['pending','needs_revision','approved','rejected','cancelled']::"EmployerClaimStatus"[])[(gs3.i % 5) + 1] AS status
  FROM generate_series(1, 30) AS gs3(i)
) AS claim_status ON claim_status.i = gs.i
JOIN companies company ON company.slug = 'demo10-company-' || (((gs.i + 39) % 60) + 1)
JOIN users claimant ON claimant.slug = 'demo10-employer-' || ((((gs.i + 39) % 60) + 1 + 9) % 60) + 1
JOIN users admin ON admin.slug = 'seed-admin'
JOIN files file ON file.slug = 'demo10-file-' || (180 + gs.i)
ON CONFLICT DO NOTHING;

INSERT INTO company_change_requests (slug, company_id, requester_id, proposed_changes, previous_values, applied_values, reason, evidence_file_id, requires_reverification, status, reviewer_id, review_reason, record_version, reviewed_at, created_at, updated_at)
SELECT
  'demo10-company-change-' || gs.i,
  company.id,
  employer.id,
  jsonb_build_object('contact_email', 'updated-company' || gs.i || '@demo.invalid', 'industry', (ARRAY['Accounting','Logistics','Hospitality','Business Services','Information Technology'])[((gs.i - 1) % 5) + 1], 'address', (ARRAY['123 Rizal Street, San Jose del Monte, Bulacan','45 Mabini Avenue, Meycauayan, Bulacan','78 Del Pilar Street, Marilao, Bulacan','210 Aguinaldo Highway, Bocaue, Bulacan','9 Bonifacio Drive, Malolos, Bulacan','56 Quezon Avenue, Santa Maria, Bulacan'])[((gs.i - 1) % 6) + 1]),
  jsonb_build_object('contact_email', 'contact-company' || gs.i || '@demo.invalid', 'industry', (ARRAY['Accounting','Retail and Wholesale','Food Processing','Trading','Consulting'])[((gs.i - 1) % 5) + 1]),
  CASE WHEN change_status.status = 'approved' THEN jsonb_build_object('contact_email', 'updated-company' || gs.i || '@demo.invalid', 'industry', (ARRAY['Accounting','Logistics','Hospitality','Business Services','Information Technology'])[((gs.i - 1) % 5) + 1]) ELSE NULL END,
  (ARRAY['Office relocated within the same city.','Contact person for internship coordination changed.','Correct the registered industry classification.','Company updated its public contact email.'])[((gs.i - 1) % 4) + 1],
  file.id,
  gs.i % 3 = 0,
  change_status.status,
  CASE WHEN change_status.status IN ('pending','cancelled') THEN NULL ELSE admin.id END,
  CASE
    WHEN change_status.status = 'approved' THEN 'Changes approved and applied.'
    WHEN change_status.status = 'rejected' THEN 'Evidence does not support the requested changes.'
    WHEN change_status.status = 'under_review' THEN 'Request is under review.'
    ELSE NULL
  END,
  1 + (gs.i % 3),
  CASE WHEN change_status.status IN ('approved','rejected') THEN TIMESTAMP WITH TIME ZONE '2026-09-02 09:00:00+08' + ((gs.i % 14) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-08-18 09:00:00+08' + ((gs.i % 16) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-09-08 09:00:00+08' + ((gs.i % 16) * interval '1 day')
FROM generate_series(1, 40) AS gs(i)
JOIN (
  SELECT gs2.i, (ARRAY['pending','under_review','approved','rejected','cancelled']::"ProtectedChangeStatus"[])[(gs2.i % 5) + 1] AS status
  FROM generate_series(1, 40) AS gs2(i)
) AS change_status ON change_status.i = gs.i
JOIN companies company ON company.slug = 'demo10-company-' || gs.i
JOIN users employer ON employer.slug = 'demo10-employer-' || gs.i
JOIN users admin ON admin.slug = 'seed-admin'
LEFT JOIN files file ON file.slug = CASE WHEN gs.i <= 30 THEN 'demo10-file-' || (210 + gs.i) ELSE NULL END
ON CONFLICT DO NOTHING;

INSERT INTO postings (slug, company_id, created_by_id, position_title, description, responsibilities, qualifications, location, work_arrangement, schedule, allowance_centavos, available_slots, deadline, expected_start_date, eligible_all_programs, allow_reapply, current_version_no, status, review_reason, reviewer_id, published_at, closed_at, archived_at, archived_by_id, archive_reason, record_version, created_at, updated_at)
SELECT
  'demo10-posting-' || src.i,
  company.id,
  employer.id,
  posting_title.title,
  posting_title.title || ' internship at ' || company.registered_name || '. The intern joins supervised onsite work and completes required internship hours.',
  'Assist senior staff, prepare records, attend coordination meetings, and complete assigned onsite tasks.',
  'Enrolled student with reliable attendance and basic office computer skills.',
  (ARRAY['San Jose del Monte, Bulacan','Meycauayan, Bulacan','Marilao, Bulacan','Bocaue, Bulacan','Malolos, Bulacan','Santa Maria, Bulacan'])[((src.i - 1) % 6) + 1],
  'onsite'::"WorkArrangement",
  CASE WHEN src.i % 4 = 0 THEN 'Monday to Friday, 8:00 AM to 12:00 NN' ELSE 'Monday to Friday, 8:00 AM to 5:00 PM' END,
  CASE WHEN src.i % 4 = 0 THEN NULL ELSE (500000 + ((src.i % 10) * 75000))::bigint END,
  6 + (src.i % 15),
  src.deadline,
  src.deadline + 3,
  src.i % 10 = 0,
  src.i % 6 <> 0,
  1 + (src.i % 2),
  src.status,
  CASE
    WHEN src.status = 'needs_revision' THEN 'Please clarify duties and qualifications.'
    WHEN src.status = 'rejected' THEN 'Posting does not meet internship requirements.'
    WHEN src.status = 'closed' THEN 'Application period closed.'
    WHEN src.status = 'archived' THEN 'Posting archived after the application period.'
    ELSE NULL
  END,
  CASE WHEN src.status IN ('published','approved','needs_revision','rejected','closed') THEN admin.id ELSE NULL END,
  CASE WHEN src.status = 'published' THEN TIMESTAMP WITH TIME ZONE '2026-08-03 09:00:00+08' + ((src.i % 18) * interval '1 day') + interval '2 days' ELSE NULL END,
  CASE WHEN src.status = 'closed' THEN TIMESTAMP WITH TIME ZONE '2026-09-20 09:00:00+08' ELSE NULL END,
  CASE WHEN src.status = 'archived' THEN TIMESTAMP WITH TIME ZONE '2026-09-25 09:00:00+08' ELSE NULL END,
  CASE WHEN src.status = 'archived' THEN admin.id ELSE NULL END,
  CASE WHEN src.status = 'archived' THEN 'Archived after placements were completed.' ELSE NULL END,
  1,
  TIMESTAMP WITH TIME ZONE '2026-08-03 09:00:00+08' + ((src.i % 18) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-28 09:00:00+08' + ((src.i % 18) * interval '1 day')
FROM (
  SELECT
    gs.i,
    CASE
      WHEN gs.i % 25 = 0 THEN 'archived'::"PostingStatus"
      WHEN gs.i % 20 = 0 THEN 'closed'::"PostingStatus"
      WHEN gs.i % 20 = 5 THEN 'draft'::"PostingStatus"
      WHEN gs.i % 20 = 9 THEN 'pending_review'::"PostingStatus"
      WHEN gs.i % 20 = 13 THEN 'needs_revision'::"PostingStatus"
      WHEN gs.i % 20 = 17 THEN 'rejected'::"PostingStatus"
      WHEN gs.i % 20 = 10 THEN 'approved'::"PostingStatus"
      ELSE 'published'::"PostingStatus"
    END AS status,
    CASE
      WHEN gs.i % 25 = 0 OR gs.i % 20 = 0 THEN DATE '2026-08-20' + ((gs.i % 15) * interval '1 day')
      ELSE DATE '2026-09-04' + ((gs.i % 15) * interval '1 day')
    END::date AS deadline
  FROM generate_series(1, 120) AS gs(i)
) AS src
JOIN companies company ON company.slug = 'demo10-company-' || (((src.i - 1) / 2) + 1)
JOIN users employer ON employer.slug = 'demo10-employer-' || (((src.i - 1) / 2) + 1)
JOIN users admin ON admin.slug = 'seed-admin'
JOIN LATERAL (
  SELECT (ARRAY['Accounting Intern','Office Operations Intern','Human Resources Intern','Data Encoding Assistant','Customer Service Assistant','Inventory Assistant','Finance Support Intern','Marketing Assistant','Records Management Intern','Payroll Assistant','Procurement Support Intern','Quality Assurance Assistant','Technical Support Intern','Reception Assistant','Business Administration Intern'])[((src.i - 1) % 15) + 1] AS title) AS posting_title ON true
ON CONFLICT DO NOTHING;

INSERT INTO posting_programs (posting_id, program_id, created_at)
SELECT
  posting.id,
  program.id,
  TIMESTAMP WITH TIME ZONE '2026-08-14 09:00:00+08' + ((src.i % 15) * interval '1 day')
FROM (
  SELECT gs.i, ((gs.i - 1) % 15) + 1 AS title_idx FROM generate_series(1, 120) AS gs(i)
) AS src
JOIN postings posting ON posting.slug = 'demo10-posting-' || src.i
JOIN LATERAL (
  SELECT unnest(
    CASE src.title_idx
      WHEN 1 THEN ARRAY['bsa','bsais','bsat']::text[]
      WHEN 2 THEN ARRAY['bsba','beed','bsed']::text[]
      WHEN 3 THEN ARRAY['bsba','bspsych']::text[]
      WHEN 4 THEN ARRAY['bsais','bsis','bsba']::text[]
      WHEN 5 THEN ARRAY['bsba','bshm','bael']::text[]
      WHEN 6 THEN ARRAY['bsba']::text[]
      WHEN 7 THEN ARRAY['bsa','bsais','bsat','bsba']::text[]
      WHEN 8 THEN ARRAY['bsba','bael']::text[]
      WHEN 9 THEN ARRAY['bsba','bscrim','bsis']::text[]
      WHEN 10 THEN ARRAY['bsa','bsais','bsat']::text[]
      WHEN 11 THEN ARRAY['bsba','bsce']::text[]
      WHEN 12 THEN ARRAY['bsce','bshm','bsba']::text[]
      WHEN 13 THEN ARRAY['bsis']::text[]
      WHEN 14 THEN ARRAY['bshm','bsba','bped']::text[]
      ELSE ARRAY['bsba','bped']::text[]
    END
  ) AS program_slug
) AS wanted ON true
JOIN programs program ON program.slug = wanted.program_slug AND program.status = 'active' AND program.archived_at IS NULL
ON CONFLICT (posting_id, program_id) DO NOTHING;

INSERT INTO posting_skills (posting_id, skill_id, skill_type, created_at)
SELECT
  posting.id,
  skill.id,
  CASE WHEN src.k = 1 THEN 'required'::"PostingSkillType" WHEN src.i % 5 = 0 THEN 'required'::"PostingSkillType" ELSE 'preferred'::"PostingSkillType" END,
  TIMESTAMP WITH TIME ZONE '2026-08-14 09:00:00+08' + ((src.i % 15) * interval '1 day')
FROM (
  SELECT gs.i, gk.k,
    CASE WHEN gk.k = 1 THEN (gs.i - 1) % 12 ELSE (gs.i + 4) % 12 END AS skill_offset
  FROM generate_series(1, 120) AS gs(i)
  CROSS JOIN generate_series(1, 2) AS gk(k)
) AS src
JOIN postings posting ON posting.slug = 'demo10-posting-' || src.i
JOIN LATERAL (
  SELECT s.id FROM skills s WHERE s.archived_at IS NULL ORDER BY s.id OFFSET src.skill_offset LIMIT 1
) AS skill ON true
ON CONFLICT (posting_id, skill_id) DO NOTHING;

INSERT INTO applications (slug, student_id, posting_id, enrollment_id, resume_file_id, status, cover_note, rejection_reason, decided_by_id, decided_at, applied_at, record_version, created_at, updated_at)
SELECT
  'demo10-application-placement-' || gs.i,
  student.id,
  posting.id,
  enrollment.id,
  resume.id,
  'offer_accepted'::"ApplicationStatus",
  'I would like to apply for this onsite internship and complete the required hours under supervision.',
  NULL,
  posting.created_by_id,
  TIMESTAMP WITH TIME ZONE '2026-08-24 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-20 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  2,
  TIMESTAMP WITH TIME ZONE '2026-08-20 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-24 09:00:00+08' + ((gs.i % 15) * interval '1 day')
FROM generate_series(1, 200) AS gs(i)
JOIN users student ON student.slug = 'demo10-student-' || gs.i
JOIN enrollments enrollment ON enrollment.slug = 'demo10-enroll-' || gs.i
JOIN LATERAL (
  SELECT ranked.id AS posting_id
  FROM (
    SELECT p.id, ROW_NUMBER() OVER (ORDER BY p.id) AS rn, COUNT(*) OVER () AS cnt
    FROM postings p
    JOIN posting_programs pp ON pp.posting_id = p.id
    WHERE p.status = 'published' AND pp.program_id = enrollment.program_id
  ) AS ranked
  WHERE ranked.rn = (((gs.i - 1) % 9) % ranked.cnt) + 1
) AS picked ON true
JOIN postings posting ON posting.id = picked.posting_id
LEFT JOIN files resume ON resume.slug = CASE WHEN gs.i % 3 = 0 THEN NULL ELSE 'demo10-file-' || (240 + ((gs.i - 1) % 60) + 1) END
ON CONFLICT DO NOTHING;

INSERT INTO applications (slug, student_id, posting_id, enrollment_id, resume_file_id, status, cover_note, rejection_reason, decided_by_id, decided_at, applied_at, record_version, created_at, updated_at)
SELECT
  'demo10-application-student-' || src.student_i,
  student.id,
  posting.id,
  enrollment.id,
  resume.id,
  src.status,
  'Interested in this onsite internship opportunity. I can work weekday schedules and complete supervised tasks.',
  CASE WHEN src.status = 'rejected' THEN 'Qualifications do not match the current posting requirements.' ELSE NULL END,
  CASE WHEN src.status IN ('shortlisted','offered','rejected','withdrawn','closed','expired','offer_declined') THEN posting.created_by_id ELSE NULL END,
  CASE WHEN src.status IN ('shortlisted','offered','rejected','withdrawn','closed','expired','offer_declined') THEN TIMESTAMP WITH TIME ZONE '2026-08-30 09:00:00+08' + ((src.i % 15) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-08-22 09:00:00+08' + ((src.i % 12) * interval '1 day'),
  CASE WHEN src.status IN ('submitted','under_review') THEN 1 ELSE 2 END,
  TIMESTAMP WITH TIME ZONE '2026-08-22 09:00:00+08' + ((src.i % 12) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-30 09:00:00+08' + ((src.i % 15) * interval '1 day')
FROM (
  SELECT
    gs.i,
    200 + gs.i AS student_i,
    (ARRAY['submitted','under_review','shortlisted','offered','rejected','withdrawn','closed','expired','offer_declined']::"ApplicationStatus"[])[(gs.i % 9) + 1] AS status
  FROM generate_series(1, 300) AS gs(i)
) AS src
JOIN users student ON student.slug = 'demo10-student-' || src.student_i
JOIN enrollments enrollment ON enrollment.slug = 'demo10-enroll-' || src.student_i
JOIN LATERAL (
  SELECT ranked.id AS posting_id
  FROM (
    SELECT p.id, ROW_NUMBER() OVER (ORDER BY p.id) AS rn, COUNT(*) OVER () AS cnt
    FROM postings p
    JOIN posting_programs pp ON pp.posting_id = p.id
    WHERE p.status IN ('published','approved','closed') AND pp.program_id = enrollment.program_id
  ) AS ranked
  WHERE ranked.rn = (((src.i * 3) % 9) % ranked.cnt) + 1
) AS picked ON true
JOIN postings posting ON posting.id = picked.posting_id
LEFT JOIN files resume ON resume.slug = CASE WHEN src.i % 4 = 0 THEN NULL ELSE 'demo10-file-' || (240 + ((src.student_i - 1) % 60) + 1) END
ON CONFLICT DO NOTHING;

INSERT INTO offers (slug, application_id, offered_by_id, sender_note, status, expires_at, responded_at, created_at, updated_at)
SELECT
  'demo10-offer-placement-' || gs.i,
  application.id,
  posting.created_by_id,
  'We are pleased to offer this onsite internship position.',
  'accepted'::"OfferStatus",
  TIMESTAMP WITH TIME ZONE '2026-09-03 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-27 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-25 09:00:00+08' + ((gs.i % 15) * interval '1 day'),
  TIMESTAMP WITH TIME ZONE '2026-08-27 09:00:00+08' + ((gs.i % 15) * interval '1 day')
FROM generate_series(1, 200) AS gs(i)
JOIN applications application ON application.slug = 'demo10-application-placement-' || gs.i
JOIN postings posting ON posting.id = application.posting_id
ON CONFLICT DO NOTHING;

INSERT INTO offers (slug, application_id, offered_by_id, sender_note, status, expires_at, responded_at, created_at, updated_at)
SELECT
  'demo10-offer-' || gs.i,
  application.id,
  posting.created_by_id,
  'Offer for the onsite internship position. Please respond before the deadline.',
  offer_status.status,
  CASE
    WHEN offer_status.status = 'pending' THEN TIMESTAMP WITH TIME ZONE '2026-12-14 09:00:00+08' + ((gs.i % 14) * interval '1 day')
    WHEN offer_status.status = 'expired' THEN TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08'
    ELSE TIMESTAMP WITH TIME ZONE '2026-09-20 09:00:00+08' + ((gs.i % 10) * interval '1 day')
  END,
  CASE
    WHEN offer_status.status = 'declined' THEN TIMESTAMP WITH TIME ZONE '2026-09-05 09:00:00+08' + ((gs.i % 10) * interval '1 day')
    WHEN offer_status.status = 'withdrawn' THEN TIMESTAMP WITH TIME ZONE '2026-09-06 09:00:00+08' + ((gs.i % 10) * interval '1 day')
    ELSE NULL
  END,
  CASE WHEN offer_status.status = 'pending' THEN TIMESTAMP WITH TIME ZONE '2026-12-07 09:00:00+08' + ((gs.i % 6) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08' + ((gs.i % 10) * interval '1 day') END,
  CASE WHEN offer_status.status = 'pending' THEN TIMESTAMP WITH TIME ZONE '2026-12-07 09:00:00+08' + ((gs.i % 6) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-08 09:00:00+08' + ((gs.i % 10) * interval '1 day') END
FROM generate_series(1, 50) AS gs(i)
JOIN (
  SELECT gs2.i, (ARRAY['pending','declined','expired','withdrawn']::"OfferStatus"[])[(gs2.i % 4) + 1] AS status
  FROM generate_series(1, 50) AS gs2(i)
) AS offer_status ON offer_status.i = gs.i
JOIN applications application ON application.slug = 'demo10-application-student-' || (200 + gs.i)
JOIN postings posting ON posting.id = application.posting_id
ON CONFLICT DO NOTHING;

INSERT INTO student_bookmarks (student_id, posting_id, created_at)
SELECT
  student.id,
  posting.id,
  TIMESTAMP WITH TIME ZONE '2026-08-25 09:00:00+08' + ((gs.i % 20) * interval '1 day')
FROM generate_series(1, 150) AS gs(i)
JOIN users student ON student.slug = 'demo10-student-' || gs.i
JOIN postings posting ON posting.slug = 'demo10-posting-' || ((((gs.i - 1) * 7) % 120) + 1)
ON CONFLICT (student_id, posting_id) DO NOTHING;

INSERT INTO student_saved_searches (student_id, name, filters, created_at, updated_at)
SELECT
  src.student_id,
  src.name,
  src.filters,
  src.created_at,
  src.updated_at
FROM (
  SELECT
    student.id AS student_id,
    (ARRAY['Onsite accounting roles','Weekday office internships','Bulacan onsite roles','Data and records roles','Hospitality internships','Logistics internships','Finance support roles','Entry level onsite roles'])[((gs.i - 1) % 8) + 1] || ' ' || gs.i AS name,
    jsonb_build_object('workArrangement', 'onsite', 'location', (ARRAY['San Jose del Monte, Bulacan','Meycauayan, Bulacan','Marilao, Bulacan','Malolos, Bulacan'])[((gs.i - 1) % 4) + 1], 'query', 'internship') AS filters,
    TIMESTAMP WITH TIME ZONE '2026-08-26 09:00:00+08' + ((gs.i % 18) * interval '1 day') AS created_at,
    TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08' + ((gs.i % 18) * interval '1 day') AS updated_at
  FROM generate_series(1, 80) AS gs(i)
  JOIN users student ON student.slug = 'demo10-student-' || (((gs.i * 37) % 500) + 1)
) AS src
WHERE NOT EXISTS (
  SELECT 1 FROM student_saved_searches existing
  WHERE existing.student_id = src.student_id AND existing.name = src.name
)
ON CONFLICT DO NOTHING;

INSERT INTO external_placement_requests (slug, student_id, enrollment_id, company_id, position_title, responsibilities, work_location, work_arrangement, schedule, expected_start_date, expected_end_date, supervisor_name, supervisor_contact, proof_of_acceptance_file_id, student_notes, status, company_review_status, reviewed_by_adviser_id, adviser_review_reason, reviewed_by_manager_id, manager_review_reason, submitted_at, decided_at, created_at, updated_at)
SELECT
  'demo10-external-placement-' || src.i,
  student.id,
  enrollment.id,
  company.id,
  (ARRAY['Accounting Intern','Office Operations Intern','Human Resources Intern','Data Encoding Assistant','Customer Service Assistant','Inventory Assistant','Finance Support Intern','Records Management Intern'])[((src.i - 1) % 8) + 1],
  'Complete assigned onsite tasks under the company supervisor and submit required internship records.',
  (ARRAY['San Jose del Monte, Bulacan','Meycauayan, Bulacan','Marilao, Bulacan','Bocaue, Bulacan'])[((src.i - 1) % 4) + 1],
  'onsite'::"WorkArrangement",
  'Monday to Friday, 8:00 AM to 5:00 PM',
  CASE WHEN src.status IN ('rejected','withdrawn') THEN src.start_date ELSE (DATE '2026-12-14' + ((src.i % 14) * interval '1 day'))::date END,
  CASE WHEN src.status IN ('rejected','withdrawn') THEN src.start_date + 90 ELSE (DATE '2026-12-14' + ((src.i % 14) * interval '1 day') + interval '90 days')::date END,
  (ARRAY['Maria Santos','Juan Reyes','Ana Garcia','Jose Mendoza','Rosa Torres','Carlo Flores'])[((src.i - 1) % 6) + 1],
  'supervisor' || src.i || '@demo.invalid',
  file.id,
  'Company issued a proof of acceptance for this external internship.',
  src.status,
  CASE
    WHEN src.status = 'draft' THEN NULL
    WHEN src.status IN ('submitted','under_review') THEN 'pending'::"ExternalCompanyReviewStatus"
    WHEN src.status = 'needs_revision' THEN 'revision_requested'::"ExternalCompanyReviewStatus"
    WHEN src.status = 'rejected' THEN 'rejected'::"ExternalCompanyReviewStatus"
    ELSE 'not_required'::"ExternalCompanyReviewStatus"
  END,
  CASE WHEN src.status IN ('under_review','needs_revision','rejected') THEN adviser.adviser_id ELSE NULL END,
  CASE
    WHEN src.status = 'needs_revision' THEN 'Please attach a clearer proof of acceptance.'
    WHEN src.status = 'rejected' THEN 'External placement details do not meet requirements.'
    ELSE NULL
  END,
  CASE WHEN src.status = 'rejected' THEN admin.id ELSE NULL END,
  CASE WHEN src.status = 'rejected' THEN 'Requirements were not satisfied.' ELSE NULL END,
  CASE WHEN src.status = 'draft' THEN NULL ELSE TIMESTAMP WITH TIME ZONE '2026-08-28 09:00:00+08' + ((src.i % 15) * interval '1 day') END,
  CASE WHEN src.status IN ('rejected','withdrawn') THEN TIMESTAMP WITH TIME ZONE '2026-09-10 09:00:00+08' + ((src.i % 12) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-08-26 09:00:00+08' + ((src.i % 15) * interval '1 day'),
  CASE WHEN src.status IN ('rejected','withdrawn') THEN TIMESTAMP WITH TIME ZONE '2026-09-11 09:00:00+08' + ((src.i % 12) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-05 09:00:00+08' + ((src.i % 15) * interval '1 day') END
FROM (
  SELECT
    gs.i,
    200 + gs.i AS student_i,
    (ARRAY['draft','submitted','under_review','needs_revision','rejected','withdrawn']::"ExternalPlacementStatus"[])[(gs.i % 6) + 1] AS status,
    (DATE '2026-09-15' + ((gs.i % 40) * interval '1 day'))::date AS start_date
  FROM generate_series(1, 120) AS gs(i)
) AS src
JOIN users student ON student.slug = 'demo10-student-' || src.student_i
JOIN enrollments enrollment ON enrollment.slug = 'demo10-enroll-' || src.student_i
JOIN companies company ON company.slug = 'demo10-company-' || (((src.i - 1) % 60) + 1)
JOIN files file ON file.slug = 'demo10-file-' || (240 + ((src.i - 1) % 60) + 1)
LEFT JOIN LATERAL (
  SELECT aa.adviser_id
  FROM adviser_assignments aa
  WHERE aa.status = 'active' AND aa.term_id = enrollment.term_id AND (aa.section_id = enrollment.section_id OR aa.program_id = enrollment.program_id)
  ORDER BY CASE WHEN aa.section_id = enrollment.section_id THEN 0 WHEN aa.program_id = enrollment.program_id THEN 1 ELSE 2 END, aa.id
  LIMIT 1
) AS adviser ON true
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;

INSERT INTO placements (slug, student_id, source, application_id, external_request_id, posting_id, company_id, enrollment_id, program_id, section_id, adviser_id, position_title, work_location, work_arrangement, schedule, supervisor_name, supervisor_contact, required_hours_snapshot, carry_over_minutes, status, confirmed_at, official_start_date, official_completion_date, deployed_at, completed_at, ended_at, end_reason, created_at, updated_at)
SELECT
  'demo10-placement-' || src.i,
  src.student_id,
  'internal'::"PlacementSource",
  src.application_id,
  NULL,
  src.posting_id,
  src.company_id,
  src.enrollment_id,
  src.program_id,
  src.section_id,
  src.adviser_id,
  src.position_title,
  src.work_location,
  'onsite'::"WorkArrangement",
  src.schedule,
  (ARRAY['Maria Santos','Juan Reyes','Ana Garcia','Jose Mendoza','Rosa Torres','Carlo Flores','Liza Ramos','Ramon Aquino'])[((src.i - 1) % 8) + 1],
  'supervisor' || src.i || '@demo.invalid',
  src.required_hours,
  CASE WHEN src.status IN ('pending_completion_review','terminated','cancelled') THEN (src.i % 5) * 60 ELSE 0 END,
  src.status,
  TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08' + ((src.i % 15) * interval '1 day'),
  src.start_date,
  src.completion_date,
  CASE WHEN src.status = 'cancelled' THEN NULL ELSE TIMESTAMP WITH TIME ZONE '2026-09-03 09:00:00+08' + ((src.i % 15) * interval '1 day') END,
  CASE WHEN src.status = 'pending_completion_review' THEN (src.completion_date::timestamp) + interval '1 day' ELSE NULL END,
  CASE
    WHEN src.status = 'pending_completion_review' THEN (src.completion_date::timestamp) + interval '1 day'
    WHEN src.status = 'terminated' THEN TIMESTAMP WITH TIME ZONE '2026-10-03 09:00:00+08' + ((src.i % 15) * interval '1 day')
    WHEN src.status = 'cancelled' THEN TIMESTAMP WITH TIME ZONE '2026-09-02 09:00:00+08' + ((src.i % 15) * interval '1 day')
    ELSE NULL
  END,
  CASE
    WHEN src.status = 'terminated' THEN 'Placement terminated after review of attendance and supervision reports.'
    WHEN src.status = 'cancelled' THEN 'Placement cancelled before deployment.'
    WHEN src.status = 'pending_completion_review' THEN 'Required internship hours completed.'
    ELSE NULL
  END,
  TIMESTAMP WITH TIME ZONE '2026-09-01 09:00:00+08' + ((src.i % 15) * interval '1 day'),
  CASE
    WHEN src.status = 'cancelled' THEN TIMESTAMP WITH TIME ZONE '2026-09-02 09:00:00+08' + ((src.i % 15) * interval '1 day')
    WHEN src.status = 'pending_completion_review' THEN (src.completion_date::timestamp) + interval '2 days'
    WHEN src.status = 'terminated' THEN TIMESTAMP WITH TIME ZONE '2026-10-04 09:00:00+08' + ((src.i % 15) * interval '1 day')
    ELSE TIMESTAMP WITH TIME ZONE '2026-12-07 09:00:00+08' + ((src.i % 6) * interval '1 day')
  END
FROM (
  SELECT
    gs.i,
    application.student_id,
    application.id AS application_id,
    application.posting_id,
    posting.company_id,
    application.enrollment_id,
    enrollment.program_id,
    enrollment.section_id,
    matching_adviser.adviser_id,
    posting.position_title,
    posting.location AS work_location,
    posting.schedule,
    program.required_hours_default AS required_hours,
    CASE
      WHEN gs.i % 25 = 0 THEN 'cancelled'::"PlacementStatus"
      ELSE (ARRAY['active','active','active','active','active','pending_completion_review','pending_completion_review','active','terminated','inactive']::"PlacementStatus"[])[(gs.i % 10) + 1]
    END AS status,
    CASE
      WHEN gs.i % 25 = 0 THEN NULL
      ELSE (DATE '2026-09-03' + ((gs.i % 15) * interval '1 day'))::date
    END AS start_date,
    CASE
      WHEN gs.i % 25 = 0 THEN NULL
      WHEN (ARRAY['active','active','active','active','active','pending_completion_review','pending_completion_review','active','terminated','inactive']::"PlacementStatus"[])[(gs.i % 10) + 1] IN ('active','inactive','pending_completion_review') THEN (DATE '2026-12-14' + ((gs.i % 14) * interval '1 day'))::date
      WHEN (ARRAY['active','active','active','active','active','pending_completion_review','pending_completion_review','active','terminated','inactive']::"PlacementStatus"[])[(gs.i % 10) + 1] = 'pending_completion_review' THEN (DATE '2026-10-18' + ((gs.i % 15) * interval '1 day'))::date
      ELSE (DATE '2026-12-02' + ((gs.i % 15) * interval '1 day'))::date
    END AS completion_date
  FROM generate_series(1, 200) AS gs(i)
  JOIN applications application ON application.slug = 'demo10-application-placement-' || gs.i
  JOIN postings posting ON posting.id = application.posting_id
  JOIN enrollments enrollment ON enrollment.id = application.enrollment_id
  JOIN programs program ON program.id = enrollment.program_id
  LEFT JOIN LATERAL (
    SELECT aa.adviser_id
    FROM adviser_assignments aa
    WHERE aa.status = 'active' AND aa.term_id = enrollment.term_id AND (aa.section_id = enrollment.section_id OR aa.program_id = enrollment.program_id)
    ORDER BY CASE WHEN aa.section_id = enrollment.section_id THEN 0 WHEN aa.program_id = enrollment.program_id THEN 1 ELSE 2 END, aa.id
    LIMIT 1
  ) AS matching_adviser ON true
) AS src
ON CONFLICT DO NOTHING;

INSERT INTO placement_change_requests (slug, placement_id, request_type, requested_by_id, reason, proposed_changes, previous_values, applied_values, status, reviewer_id, review_reason, carry_over_minutes_approved, resulting_placement_id, decided_at, created_at, updated_at)
SELECT
  'demo10-placement-change-' || src.i,
  src.placement_id,
  src.request_type,
  src.requested_by_id,
  src.reason,
  jsonb_build_object('schedule', 'Monday to Friday, 8:00 AM to 5:00 PM', 'workLocation', src.work_location),
  jsonb_build_object('schedule', 'Previous placement schedule', 'workLocation', src.work_location),
  CASE WHEN src.status = 'approved' THEN jsonb_build_object('schedule', 'Monday to Friday, 8:00 AM to 5:00 PM', 'workLocation', src.work_location) ELSE NULL END,
  src.status,
  CASE WHEN src.status IN ('under_review','approved','rejected') THEN src.reviewer_id ELSE NULL END,
  CASE
    WHEN src.status = 'approved' THEN 'Change approved.'
    WHEN src.status = 'rejected' THEN 'Request lacks sufficient supporting details.'
    WHEN src.status = 'under_review' THEN 'Request is under review.'
    ELSE NULL
  END,
  CASE WHEN src.status = 'approved' AND src.request_type IN ('transfer','cancellation') THEN (src.i % 8) * 60 ELSE NULL END,
  NULL,
  CASE WHEN src.status IN ('approved','rejected') THEN TIMESTAMP WITH TIME ZONE '2026-09-20 09:00:00+08' + ((src.i % 15) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-09-08 09:00:00+08' + ((src.i % 15) * interval '1 day'),
  CASE WHEN src.status IN ('approved','rejected') THEN TIMESTAMP WITH TIME ZONE '2026-09-21 09:00:00+08' + ((src.i % 15) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-18 09:00:00+08' + ((src.i % 15) * interval '1 day') END
FROM (
  SELECT
    gs.i,
    placement.id AS placement_id,
    placement.work_location,
    (ARRAY['cancellation','termination','transfer','detail_correction']::"PlacementRequestType"[])[(gs.i % 4) + 1] AS request_type,
    CASE WHEN gs.i % 3 = 0 THEN placement.student_id WHEN gs.i % 3 = 1 THEN company.employer_user_id ELSE COALESCE(placement.adviser_id, adviser.id) END AS requested_by_id,
    (ARRAY['Student assigned tasks outside the approved placement duties.','Company supervisor changed and details need correction.','Student needs transfer to a nearer onsite location.','Placement schedule needs correction.'])[(gs.i % 4) + 1] AS reason,
    (ARRAY['pending','under_review','approved','rejected','cancelled']::"PlacementRequestStatus"[])[(gs.i % 5) + 1] AS status,
    COALESCE(placement.adviser_id, adviser.id) AS reviewer_id
  FROM generate_series(1, 80) AS gs(i)
  JOIN placements placement ON placement.slug = 'demo10-placement-' || gs.i
  JOIN companies company ON company.id = placement.company_id
  JOIN users adviser ON adviser.slug = 'demo10-adviser-' || (((gs.i - 1) % 10) + 1)
) AS src
ON CONFLICT DO NOTHING;

INSERT INTO company_complaints (slug, company_id, placement_id, complainant_id, subject, details, status, assigned_manager_id, resolution_reason, resolved_at, created_at, updated_at)
SELECT
  'demo10-company-complaint-' || src.i,
  src.company_id,
  src.placement_id,
  src.complainant_id,
  src.subject,
  src.details,
  src.status,
  CASE WHEN src.status = 'submitted' THEN NULL ELSE admin.id END,
  CASE
    WHEN src.status = 'resolved' THEN 'Company confirmed corrective action and updated supervision arrangements.'
    WHEN src.status = 'dismissed' THEN 'Complaint was dismissed after review of placement records.'
    ELSE NULL
  END,
  CASE WHEN src.status = 'resolved' THEN TIMESTAMP WITH TIME ZONE '2026-10-05 09:00:00+08' + ((src.i % 12) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-09-15 09:00:00+08' + ((src.i % 15) * interval '1 day'),
  CASE WHEN src.status = 'resolved' THEN TIMESTAMP WITH TIME ZONE '2026-10-06 09:00:00+08' + ((src.i % 12) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-25 09:00:00+08' + ((src.i % 15) * interval '1 day') END
FROM (
  SELECT
    gs.i,
    placement.company_id,
    placement.id AS placement_id,
    placement.student_id AS complainant_id,
    (ARRAY['Intern assigned unrelated tasks','Supervisor unavailable during work hours','Work schedule differs from approved posting','Delayed feedback on required reports'])[((gs.i - 1) % 4) + 1] AS subject,
    'Complaint about supervision and tasks during the internship placement.' AS details,
    (ARRAY['submitted','under_investigation','resolved','dismissed']::"ComplaintStatus"[])[(gs.i % 4) + 1] AS status
  FROM generate_series(1, 40) AS gs(i)
  JOIN placements placement ON placement.slug = 'demo10-placement-' || gs.i
) AS src
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;

INSERT INTO company_complaints (slug, company_id, placement_id, complainant_id, subject, details, status, assigned_manager_id, resolution_reason, resolved_at, created_at, updated_at)
SELECT
  'demo10-company-complaint-' || src.i,
  company.id,
  NULL,
  student.id,
  src.subject,
  'Complaint about company responses during internship coordination.',
  src.status,
  CASE WHEN src.status = 'submitted' THEN NULL ELSE admin.id END,
  CASE
    WHEN src.status = 'resolved' THEN 'Company responded and clarified internship arrangements.'
    WHEN src.status = 'dismissed' THEN 'Complaint was dismissed after review of coordination records.'
    ELSE NULL
  END,
  CASE WHEN src.status = 'resolved' THEN TIMESTAMP WITH TIME ZONE '2026-10-08 09:00:00+08' + ((src.i % 10) * interval '1 day') ELSE NULL END,
  TIMESTAMP WITH TIME ZONE '2026-09-18 09:00:00+08' + ((src.i % 12) * interval '1 day'),
  CASE WHEN src.status = 'resolved' THEN TIMESTAMP WITH TIME ZONE '2026-10-09 09:00:00+08' + ((src.i % 10) * interval '1 day') ELSE TIMESTAMP WITH TIME ZONE '2026-09-28 09:00:00+08' + ((src.i % 12) * interval '1 day') END
FROM (
  SELECT
    40 + gs.i AS i,
    40 + gs.i AS company_i,
    (ARRAY['Slow response to internship coordination','Unclear company contact person','Posting details need correction','Company requested unavailable schedules'])[((gs.i - 1) % 4) + 1] AS subject,
    (ARRAY['submitted','under_investigation','resolved','dismissed']::"ComplaintStatus"[])[(gs.i % 4) + 1] AS status
  FROM generate_series(1, 20) AS gs(i)
) AS src
JOIN companies company ON company.slug = 'demo10-company-' || src.company_i
JOIN users student ON student.slug = 'demo10-student-' || (200 + src.i)
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;
