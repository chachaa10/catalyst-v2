CREATE TABLE "pef_events" (
  "id" BIGSERIAL PRIMARY KEY,
  "placement_id" BIGINT NOT NULL REFERENCES "placements"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('sign','upload','return','score')),
  "storage_key" TEXT UNIQUE,
  "feedback" TEXT,
  "score" INTEGER CHECK ("score" BETWEEN 0 AND 100),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("kind" = 'upload') = ("storage_key" IS NOT NULL)),
  CHECK (("kind" = 'return') = ("feedback" IS NOT NULL)),
  CHECK (("kind" = 'score') = ("score" IS NOT NULL))
);
CREATE INDEX "pef_events_placement_id_id_idx" ON "pef_events" ("placement_id", "id");
