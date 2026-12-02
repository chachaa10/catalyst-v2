import { z } from "zod";

/** A reactivation names one account. The deactivation schema lives in core. */
export const reactivateAccountSchema = z.object({
  userId: z.string().min(1, "Choose an account."),
});

export type ReactivateAccountInput = z.infer<typeof reactivateAccountSchema>;
