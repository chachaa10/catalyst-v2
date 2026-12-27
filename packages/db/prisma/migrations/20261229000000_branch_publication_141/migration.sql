BEGIN;

CREATE TYPE "AllowanceCategory" AS ENUM ('with_allowance', 'without_allowance', 'to_be_discussed');

ALTER TABLE "postings"
  ADD COLUMN "branch_based" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowance_category" "AllowanceCategory",
  ADD COLUMN "department" VARCHAR(120),
  ADD COLUMN "publication_at" TIMESTAMPTZ(6),
  ADD COLUMN "publication_by_id" BIGINT,
  ADD COLUMN "publication_failure" VARCHAR(200),
  ADD CONSTRAINT "postings_id_company_id_key" UNIQUE ("id", "company_id"),
  ADD CONSTRAINT "postings_publication_pair_check"
    CHECK (("publication_at" IS NULL) = ("publication_by_id" IS NULL));

CREATE INDEX "postings_publication_at_idx" ON "postings" ("publication_at");

ALTER TABLE "company_branches"
ADD CONSTRAINT "company_branches_id_company_id_key" UNIQUE ("id", "company_id");

CREATE TABLE "posting_branches" (
  "id" BIGSERIAL PRIMARY KEY,
  "posting_id" BIGINT NOT NULL,
  "company_id" BIGINT NOT NULL,
  "location_id" BIGINT NOT NULL,
  "target" INT NOT NULL CHECK ("target" > 0),
  UNIQUE ("posting_id", "location_id"),
  FOREIGN KEY ("posting_id", "company_id") REFERENCES "postings" ("id", "company_id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  FOREIGN KEY ("location_id", "company_id") REFERENCES "company_branches" ("id", "company_id") ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE INDEX "posting_branches_location_id_company_id_idx"
ON "posting_branches" ("location_id", "company_id");

INSERT INTO "company_branches" ("company_id", "address")
SELECT c."id", btrim(c."address") FROM "companies" c
WHERE btrim(c."address") <> ''
  AND c."status" IN ('verified', 'suspended', 'inactive', 'archived')
  AND NOT EXISTS (
    SELECT 1 FROM "company_branches" b WHERE b."company_id" = c."id"
  );

WITH exact_matches AS (
  SELECT p."id", p."company_id", min(b."id") AS location_id, p."available_slots"
  FROM "postings" p JOIN "company_branches" b ON b."company_id" = p."company_id"
  WHERE (p."published_at" IS NOT NULL OR p."status" IN ('published', 'closed'))
    AND p."work_arrangement" = 'onsite'
    AND lower(regexp_replace(btrim(p."location"), '[[:space:]]+', ' ', 'g')) =
        lower(regexp_replace(btrim(b."address"), '[[:space:]]+', ' ', 'g'))
    AND p."available_slots" > 0
  GROUP BY p."id"
  HAVING count(*) = 1
)
INSERT INTO "posting_branches" ("posting_id", "company_id", "location_id", "target")
SELECT "id", "company_id", location_id, "available_slots" FROM exact_matches;

UPDATE "postings" SET "allowance_category" = CASE
  WHEN "allowance_centavos" > 0 THEN 'with_allowance'::"AllowanceCategory"
  WHEN "allowance_centavos" = 0 THEN 'without_allowance'::"AllowanceCategory"
  ELSE NULL
END;

CREATE FUNCTION require_unpublished_posting_branch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM postings
    WHERE id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.posting_id END,
                 CASE WHEN TG_OP <> 'DELETE' THEN NEW.posting_id END)
      AND (published_at IS NOT NULL OR status IN ('published', 'closed'))
  ) THEN
    RAISE EXCEPTION 'Published workplace assignments and targets are immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER posting_branches_freeze_after_publication
BEFORE INSERT OR DELETE OR UPDATE OF posting_id, company_id, location_id, target
ON posting_branches FOR EACH ROW EXECUTE FUNCTION require_unpublished_posting_branch();

COMMIT;
