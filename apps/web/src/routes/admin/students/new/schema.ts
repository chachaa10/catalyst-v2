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

/** The browser keeps the year select as text until the action coerces it. */
export const studentDraftSchema = z
  .object({
    email: z.string(),
    extensionName: z.string(),
    firstName: z.string(),
    middleName: z.string(),
    programId: z.string(),
    sectionCourseId: z.string(),
    studentId: z.string(),
    surname: z.string(),
    yearLevel: z.string(),
  })
  .refine((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(value.email), {
    message: "Enter a valid email.",
    path: ["email"],
  })
  .refine((value) => value.firstName.trim() !== "", {
    message: "Enter the first name.",
    path: ["firstName"],
  })
  .refine((value) => value.surname.trim() !== "", {
    message: "Enter the surname.",
    path: ["surname"],
  })
  .refine((value) => value.programId.trim() !== "", {
    message: "Choose the program the student studies.",
    path: ["programId"],
  })
  .refine((value) => value.sectionCourseId.trim() !== "", {
    message: "Choose a section course.",
    path: ["sectionCourseId"],
  })
  .refine((value) => /^[0-9]{8}$/u.test(value.studentId.trim()), {
    message: "Enter 8 digits for the student ID.",
    path: ["studentId"],
  })
  .refine((value) => value.yearLevel === "3" || value.yearLevel === "4", {
    message: "Select a year.",
    path: ["yearLevel"],
  });
