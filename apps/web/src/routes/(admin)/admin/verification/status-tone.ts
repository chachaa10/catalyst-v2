import type { StatusTone } from "#lib/components/app/types.js";

const tones = {
  approved: "success",
  closed_unapproved: "attention",
  draft: "neutral",
  rejected: "danger",
  submitted: "warning",
} satisfies Record<string, StatusTone>;

const isToneKey = (status: string): status is keyof typeof tones =>
  status in tones;

export const caseTone = (status: string) =>
  isToneKey(status) ? tones[status] : "neutral";
