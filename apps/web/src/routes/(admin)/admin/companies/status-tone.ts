import { z } from "zod";

import type { StatusTone } from "#lib/components/app/index.js";

const companyStatusSchema = z.enum([
  "approved",
  "pending",
  "rejected",
  "suspended",
]);

const tones = {
  approved: "success",
  pending: "warning",
  rejected: "danger",
  suspended: "danger",
} satisfies Record<z.infer<typeof companyStatusSchema>, StatusTone>;

export const companyTone = (status: string) => {
  const parsed = companyStatusSchema.safeParse(status);

  return parsed.success ? tones[parsed.data] : "neutral";
};
