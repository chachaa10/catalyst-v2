UPDATE "posting" SET "workMode" = 'onsite' WHERE "workMode" <> 'onsite';

ALTER TYPE "WorkMode" RENAME TO "WorkMode_old";
CREATE TYPE "WorkMode" AS ENUM ('onsite');
ALTER TABLE "posting" ALTER COLUMN "workMode" TYPE "WorkMode" USING "workMode"::text::"WorkMode";
ALTER TABLE "posting" ALTER COLUMN "workMode" SET DEFAULT 'onsite';
DROP TYPE "WorkMode_old";
