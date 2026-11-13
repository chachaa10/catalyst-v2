import { z } from "zod";

const nameField = (label: string) =>
  z.string().trim().min(1, `Enter a ${label}.`).max(80);

export const createAuditorSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  firstName: nameField("first name"),
  lastName: nameField("last name"),
  middleName: z.string().trim().max(80).default(""),
});

export type CreateAuditorInput = z.infer<typeof createAuditorSchema>;
