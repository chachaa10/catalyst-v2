-- The archive is a state on the row. The retention job sets the archive time.
ALTER TABLE "placement" ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "placement_archivedAt_idx" ON "placement"("archivedAt");
