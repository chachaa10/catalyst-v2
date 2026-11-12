-- Student IDs are exactly 8 digits. Convert the old YYYY-NNNN values first.
UPDATE "student_profile"
SET "studentId" = regexp_replace("studentId", '\D', '', 'g')
WHERE "studentId" ~ '\D';

ALTER TABLE "student_profile"
ALTER COLUMN "studentId" SET DATA TYPE VARCHAR(8);

ALTER TABLE "student_profile"
ADD CONSTRAINT "student_profile_studentId_eight_digits"
CHECK ("studentId" ~ '^[0-9]{8}$');
