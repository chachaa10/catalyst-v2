\set ON_ERROR_STOP on
BEGIN;
SET TRANSACTION READ ONLY;

SELECT 'users.admin=' || count(*) FROM users WHERE role::text = 'admin'
UNION ALL
SELECT 'users.adviser=' || count(*) FROM users WHERE role::text = 'adviser'
UNION ALL
SELECT 'users.auditor=' || count(*) FROM users WHERE role::text = 'auditor'
UNION ALL
SELECT 'users.company_representative=' || count(*) FROM users WHERE role::text = 'company_representative'
UNION ALL
SELECT 'users.company_manager=' || count(*) FROM users WHERE role::text = 'company_manager'
UNION ALL
SELECT 'users.employer=' || count(*) FROM users WHERE role::text = 'employer'
UNION ALL
SELECT 'users.student=' || count(*) FROM users WHERE role::text = 'student'
UNION ALL
SELECT 'grants.admin=' || count(*) FROM permission_grants WHERE role::text = 'admin'
UNION ALL
SELECT 'grants.adviser=' || count(*) FROM permission_grants WHERE role::text = 'adviser'
UNION ALL
SELECT 'grants.auditor=' || count(*) FROM permission_grants WHERE role::text = 'auditor'
UNION ALL
SELECT 'grants.company_representative=' || count(*) FROM permission_grants WHERE role::text = 'company_representative'
UNION ALL
SELECT 'grants.company_manager=' || count(*) FROM permission_grants WHERE role::text = 'company_manager'
UNION ALL
SELECT 'grants.employer=' || count(*) FROM permission_grants WHERE role::text = 'employer'
UNION ALL
SELECT 'grants.student=' || count(*) FROM permission_grants WHERE role::text = 'student'
UNION ALL
SELECT 'invitations.legacy_users=' || count(*)
FROM users
WHERE role::text IN ('employer', 'company_manager')
  AND invitation_token_hash IS NOT NULL
UNION ALL
SELECT 'participant_roles.employer=' || count(*)
FROM thread_participants
WHERE participant_role::text = 'employer'
UNION ALL
SELECT 'participant_roles.company_manager=' || count(*)
FROM thread_participants
WHERE participant_role::text = 'company_manager'
UNION ALL
SELECT 'audit_actor_roles.employer=' || count(*)
FROM audit_logs
WHERE actor_role = 'employer'
UNION ALL
SELECT 'audit_actor_roles.company_manager=' || count(*)
FROM audit_logs
WHERE actor_role = 'company_manager'
UNION ALL
SELECT 'sessions.affected=' || count(*)
FROM sessions s
JOIN users u ON u.id IN (s.user_id, s.impersonated_by)
WHERE u.role::text IN ('employer', 'company_manager');

DO $$
DECLARE
  blockers text[] := ARRAY[]::text[];
BEGIN
  IF EXISTS (
    SELECT 1
    FROM companies c
    JOIN users u ON u.id = c.assigned_manager_id
    WHERE u.role::text <> 'company_manager'
  ) THEN
    blockers := array_append(blockers, 'reviewer_assignment_conflict');
  END IF;

  IF EXISTS (
    WITH ownership AS (
      SELECT employer_user_id AS user_id, id AS company_id
      FROM companies
      WHERE employer_user_id IS NOT NULL
      UNION
      SELECT user_id, company_id
      FROM company_representatives
      WHERE status = 'active'
        AND is_authorized_representative
        AND user_id IS NOT NULL
    )
    SELECT 1
    FROM ownership o
    JOIN users u ON u.id = o.user_id
    WHERE u.role::text <> 'employer'
  ) THEN
    blockers := array_append(blockers, 'ownership_role_conflict');
  END IF;

  IF EXISTS (
    WITH ownership AS (
      SELECT employer_user_id AS user_id, id AS company_id
      FROM companies
      WHERE employer_user_id IS NOT NULL
      UNION
      SELECT user_id, company_id
      FROM company_representatives
      WHERE status = 'active'
        AND is_authorized_representative
        AND user_id IS NOT NULL
    )
    SELECT 1
    FROM ownership
    GROUP BY user_id
    HAVING count(*) > 1
  ) THEN
    blockers := array_append(blockers, 'multiple_ownership');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM company_representatives
    WHERE status = 'active'
      AND is_authorized_representative
      AND user_id IS NOT NULL
    GROUP BY company_id
    HAVING count(DISTINCT user_id) > 1
  ) THEN
    blockers := array_append(blockers, 'duplicate_active_representative');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM company_representatives r
    JOIN companies c ON c.id = r.company_id
    WHERE r.status = 'active'
      AND r.is_authorized_representative
      AND r.user_id IS NOT NULL
      AND c.employer_user_id IS NOT NULL
      AND r.user_id <> c.employer_user_id
  ) THEN
    blockers := array_append(blockers, 'representative_owner_mismatch');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM companies
    WHERE employer_user_id IS NULL
  ) THEN
    blockers := array_append(blockers, 'missing_owner');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM users u
    WHERE u.role::text = 'employer'
      AND NOT EXISTS (
        SELECT 1 FROM companies c
        WHERE c.employer_user_id = u.id OR c.assigned_manager_id = u.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM company_representatives r WHERE r.user_id = u.id
      )
  ) THEN
    blockers := array_append(blockers, 'unlinked_legacy_employer');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM employer_claims claim
    JOIN users claimant ON claimant.id = claim.claimant_id
    WHERE claim.status = 'pending'
      AND (
        claimant.role::text <> 'employer'
        OR NOT EXISTS (
          SELECT 1
          FROM companies c
          WHERE c.id = claim.company_id AND c.employer_user_id = claim.claimant_id
        )
      )
  ) THEN
    blockers := array_append(blockers, 'ambiguous_pending_claim');
  END IF;

  IF array_length(blockers, 1) > 0 THEN
    RAISE EXCEPTION 'Identity preflight blockers: %', array_to_string(blockers, ', ');
  END IF;
END $$;

ROLLBACK;
