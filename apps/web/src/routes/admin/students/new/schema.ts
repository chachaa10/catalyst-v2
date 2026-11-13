import { z } from "zod";

export const createStudentSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  extensionName: z.string().trim().max(32, "Keep the name extension short."),
  firstName: z.string().trim().min(1, "Enter the first name."),
  lastName: z.string().trim().min(1, "Enter the last name."),
  middleName: z.string().trim().max(64, "Keep the middle name short."),
  program: z.string().trim().min(1, "Choose the program the student studies."),
  studentId: z
    .string()
    .trim()
    .regex(/^[0-9]{8}$/u, "Use exactly 8 digits."),
  yearLevel: z
    .string()
    .trim()
    .refine((value) => value === "3" || value === "4", "Select a year."),
});

export type CreateStudentSchema = typeof createStudentSchema;
