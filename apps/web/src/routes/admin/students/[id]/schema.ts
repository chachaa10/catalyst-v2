import { z } from "zod";

const nameField = (label: string) =>
  z.string().trim().min(1, `Enter a ${label}.`).max(80);

export const updateStudentSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  extensionName: z.string().trim().max(20).default(""),
  firstName: nameField("first name"),
  lastName: nameField("last name"),
  middleName: z.string().trim().max(80).default(""),
  program: z.string().trim().min(1, "Choose the program the student studies."),
  yearLevel: z
    .string()
    .trim()
    .refine((value) => value === "3" || value === "4", "Select a year."),
});

export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
