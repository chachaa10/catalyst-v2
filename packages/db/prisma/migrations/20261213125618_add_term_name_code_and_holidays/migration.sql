-- AlterTable
-- name/code are added nullable, backfilled from existing columns, then set
-- NOT NULL. code takes the slug; name is the academic year plus the
-- capitalized semester (for example "2026-2027 First").
ALTER TABLE "academic_terms" ADD COLUMN     "code" VARCHAR(160),
ADD COLUMN     "name" VARCHAR(200);

UPDATE "academic_terms" SET
    "code" = "slug",
    "name" = "academic_year" || ' ' || UPPER(LEFT("semester"::text, 1)) || SUBSTR("semester"::text, 2);

ALTER TABLE "academic_terms" ALTER COLUMN "code" SET NOT NULL,
ALTER COLUMN "name" SET NOT NULL;

-- CreateTable
CREATE TABLE "holidays" (
    "id" BIGSERIAL NOT NULL,
    "term_id" BIGINT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_holiday_term_date" ON "holidays"("term_id", "date");

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_term_id_fkey" FOREIGN KEY ("term_id") REFERENCES "academic_terms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
