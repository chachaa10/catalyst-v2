DO $$
BEGIN
  LOCK TABLE users, companies, company_representatives, sessions IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (
    SELECT 1 FROM companies c JOIN users u ON u.id = c.assigned_manager_id
    WHERE u.role <> 'company_manager'
  ) OR EXISTS (
    WITH ownership AS (
      SELECT employer_user_id AS user_id, id AS company_id FROM companies
      UNION
      SELECT user_id, company_id FROM company_representatives
      WHERE status = 'active' AND is_authorized_representative
    )
    SELECT 1 FROM ownership o JOIN users u ON u.id = o.user_id
    GROUP BY u.id, u.role
    HAVING u.role <> 'employer' OR count(*) > 1
  ) OR EXISTS (
    SELECT 1 FROM company_representatives WHERE status = 'active' AND is_authorized_representative
    GROUP BY company_id HAVING count(DISTINCT user_id) > 1
  ) OR EXISTS (
    SELECT 1 FROM company_representatives r JOIN companies c ON c.id = r.company_id
    WHERE r.status = 'active' AND r.is_authorized_representative
      AND r.user_id <> c.employer_user_id
  ) THEN
    RAISE EXCEPTION 'Resolve conflicting reviewer or representative assignments before role migration';
  END IF;

  DELETE FROM sessions s USING users u
  WHERE u.role IN ('employer', 'company_manager')
    AND u.id IN (s.user_id, s.impersonated_by);

  ALTER TYPE "UserRole" RENAME VALUE 'employer' TO 'company_representative';
  ALTER TYPE "UserRole" RENAME VALUE 'company_manager' TO 'auditor';
  ALTER TYPE "ParticipantRole" RENAME VALUE 'employer' TO 'company_representative';
  ALTER TYPE "ParticipantRole" RENAME VALUE 'company_manager' TO 'auditor';
END $$;
