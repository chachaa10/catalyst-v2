\set ON_ERROR_STOP on
BEGIN;
CREATE SCHEMA identity_rehearsal;
SET LOCAL search_path = identity_rehearsal;
CREATE TYPE "UserRole" AS ENUM ('admin','adviser','student','employer','company_manager');
CREATE TYPE "ParticipantRole" AS ENUM ('employer','company_manager','requester');
CREATE TABLE users (id bigint PRIMARY KEY, role "UserRole", invitation_token_hash text);
CREATE TABLE permission_grants (role "UserRole", resource text);
CREATE TABLE companies (id bigint, employer_user_id bigint REFERENCES users, assigned_manager_id bigint REFERENCES users);
CREATE TABLE company_representatives (company_id bigint, user_id bigint, status text, is_authorized_representative boolean);
CREATE TABLE audit_logs (actor_id bigint REFERENCES users, actor_role text);
CREATE TABLE thread_participants (participant_role "ParticipantRole");
CREATE TABLE sessions (user_id bigint, impersonated_by bigint);
INSERT INTO users VALUES (1,'employer',null),(2,'company_manager','hash'),(3,'student',null);
INSERT INTO companies VALUES (7,1,2);
INSERT INTO company_representatives VALUES (7,1,'active',true);
INSERT INTO permission_grants VALUES ('company_manager','review');
INSERT INTO audit_logs VALUES (1,'employer');
INSERT INTO thread_participants VALUES ('employer');
INSERT INTO sessions VALUES (1,null),(3,2),(3,null);
SAVEPOINT ambiguous;
UPDATE companies SET employer_user_id = null;
INSERT INTO users VALUES (4,'employer',null);
INSERT INTO company_representatives VALUES (7,4,'active',true);
\set ON_ERROR_STOP off
\ir ../prisma/migrations/20261223000100_identity_roles/migration.sql
\set ON_ERROR_STOP on
\set conflict_state :SQLSTATE
ROLLBACK TO ambiguous;
SELECT :'conflict_state' = 'P0001' AS conflict_detected \gset
\if :conflict_detected
\else
  DO $$ BEGIN RAISE EXCEPTION 'Expected conflicting ownership to stop migration'; END $$;
\endif
\ir ../prisma/migrations/20261223000100_identity_roles/migration.sql
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM users) = 3;
  ASSERT (SELECT role::text FROM users WHERE id = 2 AND invitation_token_hash = 'hash') = 'auditor';
  ASSERT (SELECT role::text FROM users JOIN companies ON users.id = employer_user_id WHERE companies.id = 7 AND assigned_manager_id = 2) = 'company_representative';
  ASSERT (SELECT role::text FROM permission_grants WHERE resource = 'review') = 'auditor';
  ASSERT (SELECT actor_role FROM audit_logs WHERE actor_id = 1) = 'employer';
  ASSERT (SELECT participant_role::text FROM thread_participants) = 'company_representative';
  ASSERT (SELECT user_id FROM sessions) = 3;
END $$;
\ir rollback-identity.sql
DO $$
BEGIN
  ASSERT (SELECT role::text FROM users WHERE id = 1) = 'employer';
  ASSERT (SELECT role::text FROM permission_grants) = 'company_manager';
  ASSERT (SELECT participant_role::text FROM thread_participants) = 'employer';
END $$;
ROLLBACK;
