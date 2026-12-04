import { z } from "zod";

export const reactivateAccountSchema = z.object({
  userId: z.string().min(1, "Choose an account."),
});

export type ReactivateAccountInput = z.infer<typeof reactivateAccountSchema>;
