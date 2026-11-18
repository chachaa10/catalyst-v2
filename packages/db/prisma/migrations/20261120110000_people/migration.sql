-- The student record can exist before its sign-in account.
-- The import writes the record and the enrollment with no account.
-- The batch account action links the account later.
ALTER TABLE "student_profile" ALTER COLUMN "userId" DROP NOT NULL;
