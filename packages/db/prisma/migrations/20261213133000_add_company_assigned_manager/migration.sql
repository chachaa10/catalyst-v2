-- AlterTable
ALTER TABLE "companies" ADD COLUMN "assigned_manager_id" BIGINT;

-- CreateIndex
CREATE INDEX "idx_companies_assigned_manager_id" ON "companies"("assigned_manager_id");

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_assigned_manager_id_fkey" FOREIGN KEY ("assigned_manager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
