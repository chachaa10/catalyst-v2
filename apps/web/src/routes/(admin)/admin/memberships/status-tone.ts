import type { MembershipStatus } from "@catalyst-v2/core/organizations";

import type { StatusTone } from "#lib/components/app/index.js";

const tones = {
  active: "active",
  pending: "warning",
  revoked: "danger",
} satisfies Record<MembershipStatus, StatusTone>;

export const membershipTone = (status: string) =>
  (status === "active" || status === "pending" || status === "revoked"
    ? tones[status]
    : "neutral") satisfies StatusTone;
