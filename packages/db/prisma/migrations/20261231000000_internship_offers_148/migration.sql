ALTER TYPE "JobType" ADD VALUE 'offer_reminder';

CREATE TYPE "OfferExtensionStatus" AS ENUM ('pending', 'approved', 'denied', 'superseded');

ALTER TABLE "offers"
  ADD COLUMN "version_no" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "previous_offer_id" BIGINT,
  ADD COLUMN "applied_branch_id" BIGINT,
  ADD COLUMN "offered_branch_id" BIGINT,
  ADD COLUMN "accepted_branch_id" BIGINT,
  ADD COLUMN "alternate_branch_consent_at" TIMESTAMPTZ(6),
  ADD COLUMN "alternate_branch_consent_text" TEXT,
  ADD COLUMN "terms_snapshot" JSONB,
  ADD COLUMN "letter_snapshot" JSONB,
  ADD COLUMN "company_pdf_file_id" BIGINT,
  ADD COLUMN "withdrawn_reason" TEXT,
  ADD COLUMN "decline_reason" TEXT,
  ADD COLUMN "resolved_by_id" BIGINT;

ALTER TABLE "offers"
  ADD CONSTRAINT "offers_previous_offer_id_fkey" FOREIGN KEY ("previous_offer_id") REFERENCES "offers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "offers_applied_branch_id_fkey" FOREIGN KEY ("applied_branch_id") REFERENCES "posting_branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "offers_offered_branch_id_fkey" FOREIGN KEY ("offered_branch_id") REFERENCES "posting_branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "offers_accepted_branch_id_fkey" FOREIGN KEY ("accepted_branch_id") REFERENCES "posting_branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "offers_company_pdf_file_id_fkey" FOREIGN KEY ("company_pdf_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  ADD CONSTRAINT "offers_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE INDEX "idx_offers_previous_offer_id" ON "offers" ("previous_offer_id");
CREATE INDEX "idx_offers_applied_branch_id" ON "offers" ("applied_branch_id");
CREATE INDEX "idx_offers_offered_branch_id" ON "offers" ("offered_branch_id");
CREATE INDEX "idx_offers_accepted_branch_id" ON "offers" ("accepted_branch_id");
CREATE INDEX "idx_offers_company_pdf_file_id" ON "offers" ("company_pdf_file_id");
CREATE INDEX "idx_offers_resolved_by_id" ON "offers" ("resolved_by_id");

WITH history AS (
  SELECT id,
    row_number() OVER versions AS version_no,
    lag(id) OVER versions AS previous_offer_id
  FROM offers
  WINDOW versions AS (PARTITION BY application_id ORDER BY created_at, id)
)
UPDATE offers o
SET version_no = history.version_no,
    previous_offer_id = history.previous_offer_id
FROM history
WHERE o.id = history.id AND history.version_no > 1;

CREATE UNIQUE INDEX "uq_one_pending_offer_per_application"
  ON "offers" ("application_id")
  WHERE "status" = 'pending';

ALTER TABLE "placements"
  ADD COLUMN "branch_id" BIGINT;

ALTER TABLE "placements"
  ADD CONSTRAINT "placements_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "posting_branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE INDEX "idx_placements_branch_id" ON "placements" ("branch_id");

UPDATE "placements" pl
SET "branch_id" = a."branch_id"
FROM "applications" a
WHERE pl."application_id" = a."id"
  AND pl."branch_id" IS NULL
  AND a."branch_id" IS NOT NULL;

UPDATE "offers" o
SET "applied_branch_id" = a."branch_id",
    "offered_branch_id" = a."branch_id"
FROM "applications" a
WHERE o."application_id" = a."id"
  AND a."branch_id" IS NOT NULL
  AND o."applied_branch_id" IS NULL
  AND o."offered_branch_id" IS NULL;

CREATE TABLE "offer_extension_requests" (
  "id" BIGSERIAL NOT NULL,
  "slug" VARCHAR(160) NOT NULL,
  "offer_id" BIGINT NOT NULL,
  "application_id" BIGINT NOT NULL,
  "requested_by_id" BIGINT NOT NULL,
  "requested_until" TIMESTAMPTZ(6) NOT NULL,
  "reason" TEXT,
  "status" "OfferExtensionStatus" NOT NULL DEFAULT 'pending',
  "decided_by_id" BIGINT,
  "decided_at" TIMESTAMPTZ(6),
  "decision_reason" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "offer_extension_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "offer_extension_requests_slug_key" ON "offer_extension_requests" ("slug");
CREATE INDEX "offer_extension_requests_offer_id_status_idx" ON "offer_extension_requests" ("offer_id", "status");
CREATE INDEX "idx_offer_extension_requests_application_id" ON "offer_extension_requests" ("application_id");
CREATE INDEX "idx_offer_extension_requests_requested_by_id" ON "offer_extension_requests" ("requested_by_id");
CREATE INDEX "idx_offer_extension_requests_decided_by_id" ON "offer_extension_requests" ("decided_by_id");

ALTER TABLE "offer_extension_requests"
  ADD CONSTRAINT "offer_extension_requests_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  ADD CONSTRAINT "offer_extension_requests_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  ADD CONSTRAINT "offer_extension_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT "offer_extension_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE OR REPLACE VIEW vw_posting_availability AS
SELECT
  p.id,
  p.slug,
  c.registered_name AS company_name,
  p.position_title,
  p.location,
  p.work_arrangement,
  p.available_slots AS slots_total,
  p.deadline,
  p.expected_start_date,
  p.published_at,
  p.eligible_all_programs,
  COALESCE(cc.confirmed_count, 0) AS confirmed_count,
  COALESCE(lo.live_offer_count, 0) AS live_offer_count,
  p.available_slots - COALESCE(cc.confirmed_count, 0) AS remaining_slots,
  COALESCE(ac.application_count, 0) AS application_count
FROM postings p
JOIN companies c ON c.id = p.company_id
LEFT JOIN (
  SELECT posting_id, count(*)::int AS confirmed_count
  FROM placements
  WHERE posting_id IS NOT NULL
    AND source = 'internal'
    AND status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review', 'completed')
  GROUP BY posting_id
) cc ON cc.posting_id = p.id
LEFT JOIN (
  SELECT a.posting_id, count(*)::int AS live_offer_count
  FROM offers o
  JOIN applications a ON a.id = o.application_id
  WHERE o.status = 'pending'
    AND (o.expires_at IS NULL OR o.expires_at > now())
  GROUP BY a.posting_id
) lo ON lo.posting_id = p.id
LEFT JOIN (
  SELECT posting_id, count(*)::int AS application_count
  FROM applications
  WHERE status IN ('submitted', 'under_review', 'shortlisted', 'offered', 'offer_declined', 'expired')
  GROUP BY posting_id
) ac ON ac.posting_id = p.id
WHERE p.status = 'published';

COMMENT ON VIEW vw_posting_availability IS
  'Published postings with derived availability: remaining_slots = available_slots - ongoing placements. Outstanding offers reserve zero slots.';
