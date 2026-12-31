import { formatCount } from "@/lib/features/admin/format.ts";

interface StudentBatchCounts {
  readonly created: number;
  readonly mailed: number;
  readonly skipped: number;
}

export const studentBatchSummary = (batch: StudentBatchCounts) =>
  `${formatCount(batch.created, "account")} created. ${formatCount(batch.mailed, "email")} sent. ${batch.skipped} skipped.`;
