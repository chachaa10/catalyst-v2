-- A URL carries a readable key instead of a row id.
--
-- A company key is built from the name, a posting key from the title, and an
-- auditor queue key is a short code. Each key is written once, so a shared
-- link keeps working after someone edits a name or a title.
-- Every step is additive. The backfill fills existing rows before the columns
-- tighten, so a populated database migrates without a reset.
BEGIN;

-- AddNullableColumn
ALTER TABLE "company" ADD COLUMN "slug" TEXT;
ALTER TABLE "posting" ADD COLUMN "slug" TEXT;
ALTER TABLE "recruitment_review_request" ADD COLUMN "code" TEXT;

-- BackfillCompany
-- A company name is unique only together with its address, so the readable key
-- repeats when the address differs. The id suffix keeps the key unique.
WITH candidate AS (
    SELECT
        "id",
        COALESCE(
            NULLIF(
                TRIM(BOTH '-' FROM
                    REGEXP_REPLACE(
                        LOWER(REGEXP_REPLACE("name", '[^a-zA-Z0-9]+', '-', 'g')),
                        '-+', '-', 'g'
                    )
                ),
                ''
            ),
            'company'
        ) AS base,
        ROW_NUMBER() OVER (
            PARTITION BY LOWER(REGEXP_REPLACE("name", '[^a-zA-Z0-9]+', '-', 'g'))
            ORDER BY "createdAt", "id"
        ) AS position
    FROM "company"
)
UPDATE "company" AS target
SET "slug" = CASE
    WHEN candidate.position = 1 THEN candidate.base
    ELSE candidate.base || '-' || LEFT(REPLACE(candidate."id", '-', ''), 6)
END
FROM candidate
WHERE target."id" = candidate."id";

-- BackfillPosting
-- A posting title repeats easily, so the same guard applies.
WITH candidate AS (
    SELECT
        "id",
        COALESCE(
            NULLIF(
                TRIM(BOTH '-' FROM
                    REGEXP_REPLACE(
                        LOWER(REGEXP_REPLACE("title", '[^a-zA-Z0-9]+', '-', 'g')),
                        '-+', '-', 'g'
                    )
                ),
                ''
            ),
            'posting'
        ) AS base,
        ROW_NUMBER() OVER (
            PARTITION BY LOWER(REGEXP_REPLACE("title", '[^a-zA-Z0-9]+', '-', 'g'))
            ORDER BY "createdAt", "id"
        ) AS position
    FROM "posting"
)
UPDATE "posting" AS target
SET "slug" = CASE
    WHEN candidate.position = 1 THEN candidate.base
    ELSE candidate.base || '-' || LEFT(REPLACE(candidate."id", '-', ''), 6)
END
FROM candidate
WHERE target."id" = candidate."id";

-- BackfillReviewRequest
-- A queue request has no name to read, so the key is a short code from the id.
UPDATE "recruitment_review_request"
SET "code" = 'rr-' || LEFT(REPLACE("id", '-', ''), 6)
WHERE "code" IS NULL;

-- The backfill covers every row, so the columns can tighten now.
ALTER TABLE "company" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "posting" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "recruitment_review_request" ALTER COLUMN "code" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "company_slug_key" ON "company"("slug");
CREATE UNIQUE INDEX "posting_slug_key" ON "posting"("slug");
CREATE UNIQUE INDEX "recruitment_review_request_code_key" ON "recruitment_review_request"("code");

COMMIT;
