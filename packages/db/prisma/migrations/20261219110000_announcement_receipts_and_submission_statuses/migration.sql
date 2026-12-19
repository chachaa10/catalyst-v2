-- AlterTable
ALTER TABLE "announcements" ADD COLUMN "requires_acknowledgment" BOOLEAN NOT NULL DEFAULT false;

-- AlterEnum
ALTER TYPE "ThreadSubjectType" ADD VALUE 'announcement';

-- AlterEnum
ALTER TYPE "DocumentSubmissionStatus" ADD VALUE 'superseded';

-- AlterEnum
ALTER TYPE "DocumentSubmissionStatus" ADD VALUE 'waived';

-- CreateTable
CREATE TABLE "announcement_receipts" (
    "id" BIGSERIAL NOT NULL,
    "announcement_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "acknowledged_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_announcement_receipt" ON "announcement_receipts"("announcement_id", "user_id");

-- CreateIndex
CREATE INDEX "idx_announcement_receipts_user_id" ON "announcement_receipts"("user_id");

-- AddForeignKey
ALTER TABLE "announcement_receipts" ADD CONSTRAINT "announcement_receipts_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "announcement_receipts" ADD CONSTRAINT "announcement_receipts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
