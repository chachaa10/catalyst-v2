INSERT INTO users (slug, name, email, email_verified, image, role, banned, ban_reason, ban_expires, two_factor_enabled, must_change_password, given_name, middle_name, surname, extension_name, birthday, gender, phone_number, address, postal_code, terms_policy_id, institution_id, status, archived_at, archived_by_id, archive_reason, created_at, updated_at)
SELECT
  src.slug,
  src.given_name || ' ' || src.surname,
  lower(src.given_name) || '.' || lower(replace(src.surname, ' ', '')) || (10 + ((src.i * 7) % 80))::text || '@demo.invalid',
  src.i % 20 <> 0,
  NULL,
  'student'::"UserRole",
  FALSE,
  NULL,
  NULL,
  FALSE,
  FALSE,
  src.given_name,
  CASE WHEN src.i % 4 = 0 THEN NULL ELSE (ARRAY['Marie','Jose','Anne','Mark','Rosa','Paul','Grace','Luis','Jane','Peter','Faith','Carlo','Dawn','Rhea','Noel','Iris','Omar','Lyn','Kyle','Beth','Rico','Mila','Dino','Cora','Vera','Hugo','Nina','Enzo','Sari','Tito']::text[])[(((src.i * 3) - 1) % 30) + 1] END,
  src.surname,
  NULL,
  DATE '2004-01-01' + (((src.i * 53) % 1460)::integer),
  src.gender,
  '090' || (1000000 + (((src.i * 7919) - 1) % 9000000))::text,
  ((src.i * 13) % 900 + 1)::text || ' ' || (ARRAY['Mabini Street','Rizal Street','Del Pilar Street','Magsaysay Street','Luna Street','Bonifacio Street','Aguinaldo Street','Quezon Street','Lopez Jaena Street','Jacinto Street']::text[])[(((src.i * 11) - 1) % 10) + 1] || ', ' || (ARRAY['Bocaue','Marilao','Balagtas','Guiguinto','Bulakan','Pandi']::text[])[(((src.i * 5) - 1) % 6) + 1] || ', Bulacan',
  (ARRAY['3023','3020','3018','3022','3019','3024']::text[])[(((src.i * 5) - 1) % 6) + 1],
  NULL,
  inst.id,
  (CASE WHEN src.i % 20 = 0 THEN 'pending_activation' WHEN src.i % 20 = 10 THEN 'deactivated' ELSE 'active' END)::"UserStatus",
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((src.i - 1) % 28)::text || ' days')::interval + ((src.i % 10)::text || ' hours')::interval,
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((src.i - 1) % 28)::text || ' days')::interval + ((src.i % 10)::text || ' hours')::interval + (((src.i % 14) + 1)::text || ' days')::interval
FROM (
  SELECT
    g.i,
    'demo10-student-' || g.i::text AS slug,
    CASE WHEN g.i % 2 = 1 THEN 'Male' ELSE 'Female' END AS gender,
    CASE WHEN g.i % 2 = 1 THEN (ARRAY['Juan','Jose','Pedro','Antonio','Manuel','Francisco','Rafael','Miguel','Luis','Carlos','Ramon','Fernando','Eduardo','Ricardo','Roberto','Vicente','Mario','Renato','Ernesto','Alfredo','Sergio','Oscar','Ruben','Dante','Romulo','Teodoro','Mariano','Rodrigo','Enrique','Jaime','Alberto','Cesar','Felix','Emiliano','Rogelio','Salvador','Arturo','Bernardo','Leopoldo','Gonzalo','Paolo','Carlo','Marco','Enzo','Vince','Joshua','Gabriel','Daniel','Samuel','Adrian']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] ELSE (ARRAY['Maria','Ana','Rosa','Cristina','Isabel','Carmen','Gloria','Lourdes','Mercedes','Teresita','Corazon','Remedios','Margarita','Josefina','Rosario','Aurora','Victoria','Angelica','Beatrice','Cecilia','Dolores','Elena','Felicia','Grace','Hannah','Irene','Jasmine','Katrina','Kristine','Liza','Lorena','Lucille','Maricel','Marian','Marissa','May','Michelle','Nicole','Patricia','Pia','Rafaela','Rachel','Rachelle','Regina','Rina','Rita','Sarah','Sofia','Teresa','Vanessa']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] END AS given_name,
    (ARRAY['Santos','Reyes','Cruz','Garcia','Mendoza','Torres','Flores','Ramos','Aquino','Navarro','Salazar','Mercado','Aguilar','Cortez','Santiago','Velasco','Corpuz','Domingo','Marquez','Soriano','Villanueva','Fernandez','Castillo','Pascual','Alvarez','Lim','Ong','Tan','Gonzales','Bautista','Ocampo','Dela Cruz','Dela Rosa','Del Rosario','Herrera','Medina','Hernandez','Gutierrez','Castro','Romero','Molina','Padilla','Aguinaldo','Miranda','Fuentes','Rosales','Silva','Evangelista','Trinidad','Tolentino']::text[])[(((((g.i - 1) / 2) / 50) * 17 + (((g.i - 1) / 2) % 50) * 11) % 50) + 1] AS surname
  FROM generate_series(1, 500) AS g(i)
) AS src
JOIN institutions inst ON inst.slug = 'main'
ON CONFLICT DO NOTHING;

INSERT INTO users (slug, name, email, email_verified, image, role, banned, ban_reason, ban_expires, two_factor_enabled, must_change_password, given_name, middle_name, surname, extension_name, birthday, gender, phone_number, address, postal_code, terms_policy_id, institution_id, status, archived_at, archived_by_id, archive_reason, created_at, updated_at)
SELECT
  src.slug,
  src.given_name || ' ' || src.surname,
  lower(src.given_name) || '.' || lower(replace(src.surname, ' ', '')) || (100 + src.i)::text || '@demo.invalid',
  TRUE,
  NULL,
  'adviser'::"UserRole",
  FALSE,
  NULL,
  NULL,
  TRUE,
  FALSE,
  src.given_name,
  CASE WHEN src.i % 4 = 0 THEN NULL ELSE (ARRAY['Marie','Jose','Anne','Mark','Rosa','Paul','Grace','Luis','Jane','Peter','Faith','Carlo','Dawn','Rhea','Noel','Iris','Omar','Lyn','Kyle','Beth','Rico','Mila','Dino','Cora','Vera','Hugo','Nina','Enzo','Sari','Tito']::text[])[(((src.i * 5) - 1) % 30) + 1] END,
  src.surname,
  NULL,
  DATE '1985-06-15' + (((src.i * 181) % 3000)::integer),
  src.gender,
  '091' || (1000000 + (((src.i * 104729) - 1) % 9000000))::text,
  ((src.i * 29) % 900 + 1)::text || ' ' || (ARRAY['Mabini Street','Rizal Street','Del Pilar Street','Magsaysay Street','Luna Street','Bonifacio Street','Aguinaldo Street','Quezon Street','Lopez Jaena Street','Jacinto Street']::text[])[(((src.i * 7) - 1) % 10) + 1] || ', ' || (ARRAY['Bocaue','Marilao','Balagtas','Guiguinto','Bulakan','Pandi']::text[])[(((src.i * 5) - 1) % 6) + 1] || ', Bulacan',
  (ARRAY['3023','3020','3018','3022','3019','3024']::text[])[(((src.i * 5) - 1) % 6) + 1],
  NULL,
  inst.id,
  'active'::"UserStatus",
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((src.i - 1) % 20)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((src.i - 1) % 20)::text || ' days')::interval + ((src.i % 7 + 1)::text || ' days')::interval
FROM (
  SELECT
    g.i,
    'demo10-adviser-' || g.i::text AS slug,
    CASE WHEN g.i % 2 = 1 THEN 'Male' ELSE 'Female' END AS gender,
    CASE WHEN g.i % 2 = 1 THEN (ARRAY['Juan','Jose','Pedro','Antonio','Manuel','Francisco','Rafael','Miguel','Luis','Carlos','Ramon','Fernando','Eduardo','Ricardo','Roberto','Vicente','Mario','Renato','Ernesto','Alfredo','Sergio','Oscar','Ruben','Dante','Romulo','Teodoro','Mariano','Rodrigo','Enrique','Jaime','Alberto','Cesar','Felix','Emiliano','Rogelio','Salvador','Arturo','Bernardo','Leopoldo','Gonzalo','Paolo','Carlo','Marco','Enzo','Vince','Joshua','Gabriel','Daniel','Samuel','Adrian']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] ELSE (ARRAY['Maria','Ana','Rosa','Cristina','Isabel','Carmen','Gloria','Lourdes','Mercedes','Teresita','Corazon','Remedios','Margarita','Josefina','Rosario','Aurora','Victoria','Angelica','Beatrice','Cecilia','Dolores','Elena','Felicia','Grace','Hannah','Irene','Jasmine','Katrina','Kristine','Liza','Lorena','Lucille','Maricel','Marian','Marissa','May','Michelle','Nicole','Patricia','Pia','Rafaela','Rachel','Rachelle','Regina','Rina','Rita','Sarah','Sofia','Teresa','Vanessa']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] END AS given_name,
    (ARRAY['Santos','Reyes','Cruz','Garcia','Mendoza','Torres','Flores','Ramos','Aquino','Navarro','Salazar','Mercado','Aguilar','Cortez','Santiago','Velasco','Corpuz','Domingo','Marquez','Soriano','Villanueva','Fernandez','Castillo','Pascual','Alvarez','Lim','Ong','Tan','Gonzales','Bautista','Ocampo','Dela Cruz','Dela Rosa','Del Rosario','Herrera','Medina','Hernandez','Gutierrez','Castro','Romero','Molina','Padilla','Aguinaldo','Miranda','Fuentes','Rosales','Silva','Evangelista','Trinidad','Tolentino']::text[])[(((((g.i - 1) / 2) % 50) * 11 + 3) % 50) + 1] AS surname
  FROM generate_series(1, 10) AS g(i)
) AS src
JOIN institutions inst ON inst.slug = 'main'
ON CONFLICT DO NOTHING;

INSERT INTO users (slug, name, email, email_verified, image, role, banned, ban_reason, ban_expires, two_factor_enabled, must_change_password, given_name, middle_name, surname, extension_name, birthday, gender, phone_number, address, postal_code, terms_policy_id, institution_id, status, archived_at, archived_by_id, archive_reason, created_at, updated_at)
SELECT
  src.slug,
  src.given_name || ' ' || src.surname,
  lower(src.given_name) || '.' || lower(replace(src.surname, ' ', '')) || (200 + src.i)::text || '@demo.invalid',
  src.i % 10 <> 0,
  NULL,
  'company_representative'::"UserRole",
  FALSE,
  NULL,
  NULL,
  src.i <= 10,
  FALSE,
  src.given_name,
  CASE WHEN src.i % 4 = 0 THEN NULL ELSE (ARRAY['Marie','Jose','Anne','Mark','Rosa','Paul','Grace','Luis','Jane','Peter','Faith','Carlo','Dawn','Rhea','Noel','Iris','Omar','Lyn','Kyle','Beth','Rico','Mila','Dino','Cora','Vera','Hugo','Nina','Enzo','Sari','Tito']::text[])[(((src.i * 7) - 1) % 30) + 1] END,
  src.surname,
  NULL,
  DATE '1988-01-01' + (((src.i * 211) % 4000)::integer),
  src.gender,
  '092' || (1000000 + (((src.i * 15485863) - 1) % 9000000))::text,
  ((src.i * 31) % 900 + 1)::text || ' ' || (ARRAY['Mabini Street','Rizal Street','Del Pilar Street','Magsaysay Street','Luna Street','Bonifacio Street','Aguinaldo Street','Quezon Street','Lopez Jaena Street','Jacinto Street']::text[])[(((src.i * 13) - 1) % 10) + 1] || ', ' || (ARRAY['Bocaue','Marilao','Balagtas','Guiguinto','Bulakan','Pandi']::text[])[(((src.i * 5) - 1) % 6) + 1] || ', Bulacan',
  (ARRAY['3023','3020','3018','3022','3019','3024']::text[])[(((src.i * 5) - 1) % 6) + 1],
  NULL,
  NULL,
  (CASE WHEN src.i % 10 = 0 THEN 'pending_activation' ELSE 'active' END)::"UserStatus",
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((src.i - 1) % 25)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((src.i - 1) % 25)::text || ' days')::interval + (((src.i % 9) + 1)::text || ' days')::interval
FROM (
  SELECT
    g.i,
    'demo10-employer-' || g.i::text AS slug,
    CASE WHEN g.i % 2 = 1 THEN 'Male' ELSE 'Female' END AS gender,
    CASE WHEN g.i % 2 = 1 THEN (ARRAY['Juan','Jose','Pedro','Antonio','Manuel','Francisco','Rafael','Miguel','Luis','Carlos','Ramon','Fernando','Eduardo','Ricardo','Roberto','Vicente','Mario','Renato','Ernesto','Alfredo','Sergio','Oscar','Ruben','Dante','Romulo','Teodoro','Mariano','Rodrigo','Enrique','Jaime','Alberto','Cesar','Felix','Emiliano','Rogelio','Salvador','Arturo','Bernardo','Leopoldo','Gonzalo','Paolo','Carlo','Marco','Enzo','Vince','Joshua','Gabriel','Daniel','Samuel','Adrian']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] ELSE (ARRAY['Maria','Ana','Rosa','Cristina','Isabel','Carmen','Gloria','Lourdes','Mercedes','Teresita','Corazon','Remedios','Margarita','Josefina','Rosario','Aurora','Victoria','Angelica','Beatrice','Cecilia','Dolores','Elena','Felicia','Grace','Hannah','Irene','Jasmine','Katrina','Kristine','Liza','Lorena','Lucille','Maricel','Marian','Marissa','May','Michelle','Nicole','Patricia','Pia','Rafaela','Rachel','Rachelle','Regina','Rina','Rita','Sarah','Sofia','Teresa','Vanessa']::text[])[(((((g.i - 1) / 2) % 50) * 37) % 50) + 1] END AS given_name,
    (ARRAY['Santos','Reyes','Cruz','Garcia','Mendoza','Torres','Flores','Ramos','Aquino','Navarro','Salazar','Mercado','Aguilar','Cortez','Santiago','Velasco','Corpuz','Domingo','Marquez','Soriano','Villanueva','Fernandez','Castillo','Pascual','Alvarez','Lim','Ong','Tan','Gonzales','Bautista','Ocampo','Dela Cruz','Dela Rosa','Del Rosario','Herrera','Medina','Hernandez','Gutierrez','Castro','Romero','Molina','Padilla','Aguinaldo','Miranda','Fuentes','Rosales','Silva','Evangelista','Trinidad','Tolentino']::text[])[(((((g.i - 1) / 2) % 50) * 11 + 7) % 50) + 1] AS surname
  FROM generate_series(1, 60) AS g(i)
) AS src
ON CONFLICT DO NOTHING;

INSERT INTO files (slug, storage_key, original_filename, mime_type, size_bytes, checksum_sha256, uploaded_by_id, visibility, scan_status, retention_expires_at, created_at, updated_at)
SELECT
  'demo10-file-' || g.i::text,
  'demo10-file-' || g.i::text || '/original',
  CASE
    WHEN g.i BETWEEN 701 AND 1200 THEN lower(replace(u.surname, ' ', '-')) || '-' || lower(u.given_name) || '-resume.' || (CASE WHEN (g.i - 700) % 10 = 0 THEN 'docx' ELSE 'pdf' END)
    WHEN g.i BETWEEN 1 AND 180 THEN (ARRAY['business-permit.pdf','company-registration.pdf','tax-identification.pdf']::text[])[((g.i - 1) % 3) + 1]
    WHEN g.i BETWEEN 181 AND 210 THEN 'proof-of-authority.pdf'
    WHEN g.i BETWEEN 211 AND 240 THEN 'company-change-evidence.pdf'
    WHEN g.i BETWEEN 241 AND 300 THEN lower(replace(u.surname, ' ', '-')) || '-' || lower(u.given_name) || '-resume.pdf'
    WHEN g.i BETWEEN 301 AND 317 THEN 'requirement-template.pdf'
    WHEN g.i BETWEEN 318 AND 516 THEN 'placement-requirement.pdf'
    WHEN g.i BETWEEN 517 AND 716 THEN 'weekly-accomplishment-report.pdf'
    ELSE 'document.pdf'
  END,
  CASE WHEN g.i BETWEEN 701 AND 1200 AND (g.i - 700) % 10 = 0 THEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ELSE 'application/pdf' END,
  20480 + ((g.i * 7919) % 5000000),
  md5('demo10-file-' || g.i::text) || md5('demo10-file-checksum-' || g.i::text),
  u.id,
  (CASE WHEN g.i % 20 = 0 THEN 'public' ELSE 'private' END)::"FileVisibility",
  (CASE WHEN g.i % 7 = 0 THEN 'pending' ELSE 'clean' END)::"ScanStatus",
  CASE WHEN g.i % 3 = 0 THEN TIMESTAMPTZ '2027-06-01 00:00:00+08' + (((g.i % 180)::text || ' days')::interval) ELSE NULL END,
  TIMESTAMPTZ '2026-06-15 10:00:00+08' + ((g.i % 90)::text || ' days')::interval + ((g.i % 12)::text || ' hours')::interval,
  TIMESTAMPTZ '2026-06-15 10:00:00+08' + ((g.i % 90)::text || ' days')::interval + ((g.i % 12)::text || ' hours')::interval + (((g.i % 5) + 1)::text || ' days')::interval
FROM generate_series(1, 1200) AS g(i)
JOIN users u ON u.slug = CASE
  WHEN g.i BETWEEN 701 AND 1200 THEN 'demo10-student-' || (g.i - 700)::text
  WHEN g.i BETWEEN 1 AND 180 THEN 'demo10-employer-' || (((g.i - 1) / 3) + 1)::text
  WHEN g.i BETWEEN 181 AND 210 THEN 'demo10-employer-' || (((((g.i - 180 + 39) % 60) + 1 + 9) % 60) + 1)::text
  WHEN g.i BETWEEN 211 AND 240 THEN 'demo10-employer-' || (g.i - 210)::text
  WHEN g.i BETWEEN 241 AND 300 THEN 'demo10-student-' || (g.i - 240)::text
  WHEN g.i BETWEEN 301 AND 317 THEN 'seed-admin'
  WHEN g.i BETWEEN 318 AND 516 THEN 'demo10-student-' || (g.i - 316)::text
  WHEN g.i BETWEEN 517 AND 716 THEN 'demo10-student-' || (g.i - 516)::text
  ELSE 'demo10-student-' || (((g.i - 1) % 500) + 1)::text
END
ON CONFLICT DO NOTHING;

WITH ranked_programs AS (
  SELECT p.id, p.abbreviation, p.ojt_start_year, row_number() OVER (ORDER BY p.slug) - 1 AS pos
  FROM programs p
  WHERE p.status = 'active' AND p.archived_at IS NULL
)
INSERT INTO student_profiles (user_id, student_id, resume_file_id, preferred_locations, bio, created_at, updated_at)
SELECT
  u.id,
  '2027' || lpad(g.i::text, 4, '0'),
  f.id,
  (ARRAY['Bocaue, Bulacan','Marilao, Bulacan','Balagtas, Bulacan','Guiguinto, Bulacan','Bulakan, Bulacan','Pandi, Bulacan']::text[])[((g.i - 1) % 6) + 1],
  (CASE rp.ojt_start_year WHEN 1 THEN 'First-year' WHEN 2 THEN 'Second-year' WHEN 3 THEN 'Third-year' WHEN 4 THEN 'Fourth-year' ELSE rp.ojt_start_year::text || '-year' END) || ' ' || rp.abbreviation || ' student interested in ' || (CASE rp.abbreviation WHEN 'BSA' THEN (ARRAY['bookkeeping and payroll records','financial reporting','auditing support tasks']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSAIS' THEN (ARRAY['accounting systems and computerized bookkeeping','business data encoding','office payroll systems']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSAT' THEN (ARRAY['accounting technology tools','transaction recording','payroll support']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSBA' THEN (ARRAY['office operations and business support','inventory and procurement assistance','customer service operations']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSCE' THEN (ARRAY['construction site documentation','project planning support','site safety record keeping']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSCRIM' THEN (ARRAY['law enforcement records support','public safety office work','incident documentation']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BAEL' THEN (ARRAY['English communication and media writing','editorial support','broadcast and content assistance']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSHM' THEN (ARRAY['hotel front office operations','food service operations','guest assistance']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSIS' THEN (ARRAY['information systems support','database and network assistance','technical support for office systems']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSPSYCH' THEN (ARRAY['human resource support','behavioral observation records','guidance office assistance']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BEEd' THEN (ARRAY['elementary classroom assistance','teaching support materials','school office coordination']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSEd' THEN (ARRAY['secondary classroom assistance','lesson material preparation','school office coordination']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BPEd' THEN (ARRAY['sports program assistance','physical education activities','event coordination']::text[])[(((g.i - 1) / 13) % 3) + 1] ELSE (ARRAY['office systems and supervised industry training','office records and reporting','supervised workplace training']::text[])[(((g.i - 1) / 13) % 3) + 1] END) || '. ' || (ARRAY['Available for supervised onsite training during weekdays.','Has experience helping with office records and client inquiries.','Comfortable with common office applications and basic encoding tasks.','Values punctual attendance and clear coordination with supervisors.','Has helped organize files and track routine transaction details.','Interested in practical workplace exposure and guided mentoring.','Can support front desk tasks and follow written procedures.','Has practice preparing simple reports and checking details.','Works well in a team and follows instructions carefully.','Has assisted with inventory counts and document filing.','Ready to learn workplace systems under a host supervisor.','Has basic experience with spreadsheets and routine correspondence.']::text[])[(((g.i * 7) - 1) % 12) + 1],
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((g.i - 1) % 28)::text || ' days')::interval + ((g.i % 10)::text || ' hours')::interval,
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((g.i - 1) % 28)::text || ' days')::interval + ((g.i % 10)::text || ' hours')::interval + (((g.i % 10) + 1)::text || ' days')::interval
FROM generate_series(1, 500) AS g(i)
JOIN ranked_programs rp ON rp.pos = (g.i - 1) % 13
JOIN users u ON u.slug = 'demo10-student-' || g.i::text
LEFT JOIN files f ON f.slug = CASE WHEN g.i % 5 = 0 THEN NULL ELSE 'demo10-file-' || (700 + g.i)::text END
ON CONFLICT DO NOTHING;

INSERT INTO staff_profiles (slug, user_id, employee_id, created_at, updated_at)
SELECT
  'demo10-staff-profile-' || g.i::text,
  u.id,
  'demo10-employee-' || g.i::text,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 10) AS g(i)
JOIN users u ON u.slug = 'demo10-adviser-' || g.i::text
ON CONFLICT DO NOTHING;

WITH ranked_programs AS (
  SELECT p.id, p.abbreviation, p.ojt_start_year, row_number() OVER (ORDER BY p.slug) - 1 AS pos
  FROM programs p
  WHERE p.status = 'active' AND p.archived_at IS NULL
)
INSERT INTO sections (slug, term_id, program_id, year_level, section_identifier, generated_name, status, archived_at, archived_by_id, archive_reason, created_by_id, updated_by_id, created_at, updated_at)
SELECT
  'demo10-section-' || g.i::text,
  term.id,
  rp.id,
  rp.ojt_start_year,
  'D' || (((g.i - 1) / 13) + 1)::text,
  rp.abbreviation || rp.ojt_start_year::text || 'D' || (((g.i - 1) / 13) + 1)::text,
  'active'::"SectionStatus",
  NULL,
  NULL,
  NULL,
  admin.id,
  admin.id,
  TIMESTAMPTZ '2026-06-01 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval,
  TIMESTAMPTZ '2026-06-01 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 30) AS g(i)
JOIN ranked_programs rp ON rp.pos = (g.i - 1) % 13
JOIN academic_terms term ON term.slug = 'seed-term' AND term.status = 'active' AND term.archived_at IS NULL
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;

INSERT INTO skills (slug, name, archived_at, archived_by_id, archive_reason, created_by_id, updated_by_id, created_at, updated_at)
SELECT
  (ARRAY['demo10-skill-customer-support','demo10-skill-cloud-fundamentals','demo10-skill-network-basics','demo10-skill-bookkeeping','demo10-skill-payroll-processing','demo10-skill-inventory-tracking','demo10-skill-technical-writing','demo10-skill-graphic-design','demo10-skill-video-editing','demo10-skill-social-media','demo10-skill-web-research','demo10-skill-meeting-facilitation','demo10-skill-risk-awareness','demo10-skill-compliance-checks','demo10-skill-time-management','demo10-skill-public-speaking','demo10-skill-negotiation','demo10-skill-data-visualization','demo10-skill-scripting-basics','demo10-skill-hardware-troubleshooting']::text[])[g.i],
  (ARRAY['Customer support','Cloud fundamentals','Network basics','Bookkeeping','Payroll processing','Inventory tracking','Technical writing','Graphic design','Video editing','Social media','Web research','Meeting facilitation','Risk awareness','Compliance checks','Time management','Public speaking','Negotiation','Data visualization','Scripting basics','Hardware troubleshooting']::text[])[g.i],
  NULL,
  NULL,
  NULL,
  admin.id,
  admin.id,
  TIMESTAMPTZ '2026-06-01 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval,
  TIMESTAMPTZ '2026-06-01 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 20) AS g(i)
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;

WITH ranked_programs AS (
  SELECT p.id, p.ojt_start_year, row_number() OVER (ORDER BY p.slug) - 1 AS pos
  FROM programs p
  WHERE p.status = 'active' AND p.archived_at IS NULL
)
INSERT INTO enrollments (slug, student_id, term_id, program_id, section_id, year_level, status, enrolled_at, ended_at, created_at, updated_at)
SELECT
  'demo10-enroll-' || g.i::text,
  stu.id,
  term.id,
  rp.id,
  sec.id,
  rp.ojt_start_year,
  (CASE WHEN g.i % 20 = 0 THEN 'withdrawn' WHEN g.i % 20 = 10 THEN 'inactive' ELSE 'enrolled' END)::"EnrollmentStatus",
  TIMESTAMPTZ '2026-06-02 08:00:00+08' + ((g.i % 20)::text || ' days')::interval,
  CASE WHEN g.i % 20 = 0 OR g.i % 20 = 10 THEN TIMESTAMPTZ '2026-10-15 08:00:00+08' + ((g.i % 10)::text || ' days')::interval ELSE NULL END,
  TIMESTAMPTZ '2026-06-02 08:00:00+08' + ((g.i % 20)::text || ' days')::interval,
  TIMESTAMPTZ '2026-06-02 08:00:00+08' + ((g.i % 20)::text || ' days')::interval + (((g.i % 12) + 1)::text || ' days')::interval
FROM generate_series(1, 500) AS g(i)
JOIN users stu ON stu.slug = 'demo10-student-' || g.i::text
JOIN academic_terms term ON term.slug = 'seed-term' AND term.status = 'active' AND term.archived_at IS NULL
JOIN ranked_programs rp ON rp.pos = (g.i - 1) % 13
JOIN sections sec ON sec.slug = 'demo10-section-' || (((((g.i - 1) / 13) % 3) % (CASE WHEN (g.i - 1) % 13 < 4 THEN 3 ELSE 2 END)) * 13 + ((g.i - 1) % 13) + 1)::text
ON CONFLICT DO NOTHING;

WITH ranked_programs AS (
  SELECT p.id, p.abbreviation, row_number() OVER (ORDER BY p.slug) - 1 AS pos
  FROM programs p
  WHERE p.status = 'active' AND p.archived_at IS NULL
)
INSERT INTO student_skills (student_id, skill_id, created_at)
SELECT
  stu.id,
  s.id,
  TIMESTAMPTZ '2026-06-10 09:00:00+08' + ((g.i % 60)::text || ' days')::interval
FROM generate_series(1, 500) AS g(i)
JOIN ranked_programs rp ON rp.pos = (g.i - 1) % 13
JOIN users stu ON stu.slug = 'demo10-student-' || g.i::text
JOIN skills s ON s.slug = (CASE rp.abbreviation WHEN 'BSA' THEN (ARRAY['demo10-skill-bookkeeping','demo10-skill-payroll-processing','demo10-skill-data-visualization']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSAIS' THEN (ARRAY['demo10-skill-bookkeeping','demo10-skill-data-visualization','demo10-skill-cloud-fundamentals']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSAT' THEN (ARRAY['demo10-skill-bookkeeping','demo10-skill-inventory-tracking','demo10-skill-payroll-processing']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSBA' THEN (ARRAY['demo10-skill-customer-support','demo10-skill-inventory-tracking','demo10-skill-negotiation']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSCE' THEN (ARRAY['demo10-skill-compliance-checks','demo10-skill-risk-awareness','demo10-skill-time-management']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSCRIM' THEN (ARRAY['demo10-skill-risk-awareness','demo10-skill-compliance-checks','demo10-skill-time-management']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BAEL' THEN (ARRAY['demo10-skill-technical-writing','demo10-skill-public-speaking','demo10-skill-graphic-design','demo10-skill-video-editing']::text[])[(((g.i - 1) / 13) % 4) + 1] WHEN 'BSHM' THEN (ARRAY['demo10-skill-customer-support','demo10-skill-social-media','demo10-skill-meeting-facilitation']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSIS' THEN (ARRAY['demo10-skill-network-basics','demo10-skill-cloud-fundamentals','demo10-skill-scripting-basics','demo10-skill-hardware-troubleshooting']::text[])[(((g.i - 1) / 13) % 4) + 1] WHEN 'BSPSYCH' THEN (ARRAY['demo10-skill-web-research','demo10-skill-meeting-facilitation','demo10-skill-public-speaking']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BEEd' THEN (ARRAY['demo10-skill-public-speaking','demo10-skill-technical-writing','demo10-skill-meeting-facilitation']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BSEd' THEN (ARRAY['demo10-skill-meeting-facilitation','demo10-skill-technical-writing','demo10-skill-public-speaking']::text[])[(((g.i - 1) / 13) % 3) + 1] WHEN 'BPEd' THEN (ARRAY['demo10-skill-time-management','demo10-skill-meeting-facilitation','demo10-skill-customer-support']::text[])[(((g.i - 1) / 13) % 3) + 1] ELSE (ARRAY['demo10-skill-customer-support','demo10-skill-cloud-fundamentals','demo10-skill-network-basics','demo10-skill-bookkeeping','demo10-skill-payroll-processing','demo10-skill-inventory-tracking','demo10-skill-technical-writing','demo10-skill-graphic-design','demo10-skill-video-editing','demo10-skill-social-media','demo10-skill-web-research','demo10-skill-meeting-facilitation','demo10-skill-risk-awareness','demo10-skill-compliance-checks','demo10-skill-time-management','demo10-skill-public-speaking','demo10-skill-negotiation','demo10-skill-data-visualization','demo10-skill-scripting-basics','demo10-skill-hardware-troubleshooting']::text[])[((g.i - 1) % 20) + 1] END) AND s.archived_at IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO adviser_assignments (slug, adviser_id, term_id, program_id, year_level, section_id, status, assigned_by_id, revoked_at, revoke_reason, created_at, updated_at)
SELECT
  'demo10-adviser-assignment-' || g.i::text,
  adv.id,
  term.id,
  sec.program_id,
  sec.year_level,
  sec.id,
  (CASE WHEN g.i % 15 = 0 THEN 'revoked' ELSE 'active' END)::"AdviserAssignmentStatus",
  admin.id,
  CASE WHEN g.i % 15 = 0 THEN TIMESTAMPTZ '2026-09-01 08:00:00+08' ELSE NULL END,
  CASE WHEN g.i % 15 = 0 THEN 'Demo10 fixture reassignment' ELSE NULL END,
  TIMESTAMPTZ '2026-06-05 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval,
  TIMESTAMPTZ '2026-06-05 08:00:00+08' + (((g.i - 1) % 10)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 30) AS g(i)
JOIN users adv ON adv.slug = 'demo10-adviser-' || (((g.i - 1) % 10) + 1)::text
JOIN academic_terms term ON term.slug = 'seed-term' AND term.status = 'active' AND term.archived_at IS NULL
JOIN sections sec ON sec.slug = 'demo10-section-' || g.i::text
JOIN users admin ON admin.slug = 'seed-admin'
ON CONFLICT DO NOTHING;

INSERT INTO accounts (account_id, provider_id, user_id, access_token, refresh_token, id_token, access_token_expires_at, refresh_token_expires_at, scope, password, created_at, updated_at)
SELECT
  'demo10-student-' || g.i::text,
  'demo10-credential',
  u.id,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((g.i - 1) % 28)::text || ' days')::interval,
  TIMESTAMPTZ '2026-06-01 09:00:00+08' + (((g.i - 1) % 28)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 500) AS g(i)
JOIN users u ON u.slug = 'demo10-student-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO accounts (account_id, provider_id, user_id, access_token, refresh_token, id_token, access_token_expires_at, refresh_token_expires_at, scope, password, created_at, updated_at)
SELECT
  'demo10-adviser-' || g.i::text,
  'demo10-credential',
  u.id,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 10) AS g(i)
JOIN users u ON u.slug = 'demo10-adviser-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO accounts (account_id, provider_id, user_id, access_token, refresh_token, id_token, access_token_expires_at, refresh_token_expires_at, scope, password, created_at, updated_at)
SELECT
  'demo10-employer-' || g.i::text,
  'demo10-credential',
  u.id,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((g.i - 1) % 25)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((g.i - 1) % 25)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 60) AS g(i)
JOIN users u ON u.slug = 'demo10-employer-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO sessions (expires_at, token, created_at, updated_at, ip_address, user_agent, user_id, impersonated_by)
SELECT
  TIMESTAMPTZ '2025-01-01 09:00:00+08' + (((g.i * 7) % 300)::text || ' days')::interval + '30 days'::interval,
  'demo10-session-' || u.slug,
  TIMESTAMPTZ '2025-01-01 09:00:00+08' + (((g.i * 7) % 300)::text || ' days')::interval,
  TIMESTAMPTZ '2025-01-01 09:00:00+08' + (((g.i * 7) % 300)::text || ' days')::interval + '1 day'::interval,
  '127.0.0.1',
  'demo10-inert-expired-fixture',
  u.id,
  NULL
FROM generate_series(10, 500, 10) AS g(i)
JOIN users u ON u.slug = 'demo10-student-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO verifications (identifier, value, expires_at, created_at, updated_at)
SELECT
  'demo10-student-' || g.i::text || '@demo.invalid',
  'demo10-inert-verification-' || g.i::text,
  TIMESTAMPTZ '2025-02-01 09:00:00+08' + (((g.i * 3) % 180)::text || ' days')::interval + '7 days'::interval,
  TIMESTAMPTZ '2025-02-01 09:00:00+08' + (((g.i * 3) % 180)::text || ' days')::interval,
  TIMESTAMPTZ '2025-02-01 09:00:00+08' + (((g.i * 3) % 180)::text || ' days')::interval + '1 day'::interval
FROM generate_series(10, 500, 10) AS g(i)
ON CONFLICT DO NOTHING;

INSERT INTO two_factors (secret, backup_codes, user_id, verified, failed_verification_count, locked_until, created_at, updated_at)
SELECT
  'demo10-inert-two-factor-secret-adviser-' || g.i::text,
  'demo10-inert-backup-codes-adviser-' || g.i::text,
  u.id,
  FALSE,
  g.i % 3,
  CASE WHEN g.i % 3 = 0 THEN TIMESTAMPTZ '2025-03-01 09:00:00+08' ELSE NULL END,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-20 09:00:00+08' + (((g.i - 1) % 20)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 10) AS g(i)
JOIN users u ON u.slug = 'demo10-adviser-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO two_factors (secret, backup_codes, user_id, verified, failed_verification_count, locked_until, created_at, updated_at)
SELECT
  'demo10-inert-two-factor-secret-employer-' || g.i::text,
  'demo10-inert-backup-codes-employer-' || g.i::text,
  u.id,
  FALSE,
  g.i % 3,
  CASE WHEN g.i % 3 = 0 THEN TIMESTAMPTZ '2025-03-01 09:00:00+08' ELSE NULL END,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((g.i - 1) % 25)::text || ' days')::interval,
  TIMESTAMPTZ '2026-05-25 09:00:00+08' + (((g.i - 1) % 25)::text || ' days')::interval + '1 day'::interval
FROM generate_series(1, 10) AS g(i)
JOIN users u ON u.slug = 'demo10-employer-' || g.i::text
ON CONFLICT DO NOTHING;

INSERT INTO rate_limits (rate_key, count, last_request)
SELECT
  'demo10-rate-limit-' || g.i::text,
  g.i % 5,
  1735689600000 + (g.i::bigint * 60000)
FROM generate_series(1, 20) AS g(i)
ON CONFLICT DO NOTHING;
