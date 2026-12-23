DO $$
BEGIN
  DELETE FROM sessions s USING users u
  WHERE u.role IN ('company_representative', 'auditor')
    AND u.id IN (s.user_id, s.impersonated_by);

  ALTER TYPE "ParticipantRole" RENAME VALUE 'auditor' TO 'company_manager';
  ALTER TYPE "ParticipantRole" RENAME VALUE 'company_representative' TO 'employer';
  ALTER TYPE "UserRole" RENAME VALUE 'auditor' TO 'company_manager';
  ALTER TYPE "UserRole" RENAME VALUE 'company_representative' TO 'employer';
END $$;
