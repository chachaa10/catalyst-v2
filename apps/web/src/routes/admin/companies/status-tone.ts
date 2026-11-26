import type { StatusTone } from "#lib/components/app/index.js";

const tones: Record<string, StatusTone> = {
  approved: "success",
  pending: "warning",
  rejected: "danger",
  suspended: "attention",
};

export const companyTone = (status: string): StatusTone =>
  tones[status] ?? "neutral";
