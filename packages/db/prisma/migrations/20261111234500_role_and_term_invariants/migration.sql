-- Enforce one active term per institution.
CREATE UNIQUE INDEX "term_one_active_key" ON "term"("institutionId") WHERE "state" = 'active';

-- Enforce the user reference for each role assignment.
ALTER TABLE "user_role_assignment"
ADD CONSTRAINT "user_role_assignment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "user"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
