import { formatStatus } from "#lib/features/admin/format.ts";

const reviewStatusLabels = new Map([
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["resubmitted", "Resubmitted"],
  ["revision", "Awaiting revision"],
  ["reviewing", "Under review"],
  ["submitted", "Submitted"],
  ["withdrawn", "Withdrawn"],
]);

export const reviewStatusLabel = (status: string) =>
  reviewStatusLabels.get(status) ?? formatStatus(status);
