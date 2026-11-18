import type { StatusTone } from "#lib/components/app/index.js";

const tones: Record<string, StatusTone> = {
  active: "success",
  pending: "warning",
  revoked: "danger",
};

export const membershipTone = (status: string): StatusTone =>
  tones[status] ?? "neutral";
