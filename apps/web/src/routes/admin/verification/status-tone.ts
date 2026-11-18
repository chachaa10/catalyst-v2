import type { StatusTone } from "#lib/components/app/index.js";

const tones: Record<string, StatusTone> = {
  approved: "success",
  closed_unapproved: "attention",
  draft: "neutral",
  rejected: "danger",
  submitted: "warning",
};

export const caseTone = (status: string): StatusTone =>
  tones[status] ?? "neutral";
