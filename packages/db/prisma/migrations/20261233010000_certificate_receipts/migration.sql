CREATE TABLE "certificate_receipts" (
  "id" BIGSERIAL PRIMARY KEY,
  "placement_id" BIGINT NOT NULL REFERENCES "placements"("id") ON DELETE CASCADE,
  "adviser_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "certified_hours" INTEGER NOT NULL CHECK ("certified_hours" > 0),
  "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "certificate_receipts_placement_id_id_idx" ON "certificate_receipts" ("placement_id", "id");
CREATE INDEX "certificate_receipts_adviser_id_idx" ON "certificate_receipts" ("adviser_id");
