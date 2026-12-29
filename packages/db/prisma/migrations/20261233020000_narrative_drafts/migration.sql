CREATE TABLE "narrative_drafts" (
  "placement_id" BIGINT PRIMARY KEY REFERENCES "placements" ("id") ON DELETE CASCADE,
  "file_id" BIGINT NOT NULL UNIQUE REFERENCES "files" ("id") ON DELETE RESTRICT
);
