-- The initial folder draft holds partial student work between visits.
-- A draft is not a submission, so it holds no decision and no revision.
BEGIN;

-- CreateEnum
CREATE TYPE "FolderDraftRoute" AS ENUM ('portal', 'outside');

-- CreateTable
CREATE TABLE "folder_draft" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "route" "FolderDraftRoute",
    "outsideCompanyName" TEXT,
    "outsideCompanyAddress" TEXT,
    "companyAcceptanceDocumentId" TEXT,
    "memorandumDocumentId" TEXT,
    "statementOfCoResponsibilityDocumentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folder_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "folder_draft_profileId_key" ON "folder_draft"("profileId");

-- AddForeignKey
ALTER TABLE "folder_draft" ADD CONSTRAINT "folder_draft_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "student_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
