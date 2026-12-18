-- AlterTable
ALTER TABLE "users" ADD COLUMN     "invitation_token_expires_at" TIMESTAMPTZ(6),
ADD COLUMN     "invitation_token_hash" VARCHAR(64);
