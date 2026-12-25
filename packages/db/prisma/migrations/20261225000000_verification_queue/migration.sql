-- CreateEnum
CREATE TYPE "VerificationKind" AS ENUM ('registration', 'proposal', 'claim', 'replacement', 'change', 'renewal');

-- CreateEnum
CREATE TYPE "VerificationState" AS ENUM ('submitted', 'reviewing', 'revision', 'resubmitted', 'approved', 'rejected', 'withdrawn');

-- CreateTable
CREATE TABLE "verification_requests" (
    "id" BIGSERIAL NOT NULL,
    "reference" TEXT NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "applicant_id" BIGINT NOT NULL,
    "owner_id" BIGINT,
    "kind" "VerificationKind" NOT NULL,
    "status" "VerificationState" NOT NULL DEFAULT 'submitted',
    "company_name" TEXT NOT NULL,
    "organization_type" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "missing" TEXT[],
    "duplicates" TEXT[],
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activity_at" TIMESTAMPTZ(3),
    "resubmitted_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "reminded" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "verification_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_events" (
    "id" BIGSERIAL NOT NULL,
    "reference" TEXT NOT NULL,
    "actor_id" BIGINT,
    "previous_owner" BIGINT,
    "owner_id" BIGINT,
    "action" TEXT NOT NULL,
    "text" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "verification_requests_reference_key" ON "verification_requests"("reference");

-- CreateIndex
CREATE INDEX "verification_requests_institution_id_submitted_at_idx" ON "verification_requests"("institution_id", "submitted_at");

-- CreateIndex
CREATE INDEX "verification_requests_completed_at_activity_at_idx" ON "verification_requests"("completed_at", "activity_at");

-- CreateIndex
CREATE INDEX "verification_events_reference_created_at_idx" ON "verification_events"("reference", "created_at");

-- AddForeignKey
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_reference_fkey" FOREIGN KEY ("reference") REFERENCES "verification_requests"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;
