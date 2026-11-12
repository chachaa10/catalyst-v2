import { z } from "zod";

export const updateAuditorSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  extensionName: z.string().trim().max(20).default(""),
  firstName: z.string().trim().min(1, "Enter a first name.").max(80),
  lastName: z.string().trim().max(80).default(""),
  middleName: z.string().trim().max(80).default(""),
});

export type UpdateAuditorInput = z.infer<typeof updateAuditorSchema>;
