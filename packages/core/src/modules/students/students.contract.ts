import { z } from "zod";

import { dataRequestTypes, studentIdPattern } from "./domain/students";

/**
 * The browser-safe surface of the module: schemas and plain constants.
 * Import this subpath in a component. The public facade also holds server code.
 */
export {
  csvColumns,
  studentFieldNames,
  studentIdPattern,
  studentYearLevels,
} from "./domain/students";
export type {
  ImportPreview,
  ImportRowResult,
  ImportRowStatus,
} from "./domain/students";

export const studentFormSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  extensionName: z.string().trim().max(32).default(""),
  firstName: z.string().trim().min(1, "Enter the first name.").max(80),
  middleName: z.string().trim().max(80).default(""),
  programId: z
    .string()
    .trim()
    .min(1, "Choose the program the student studies."),
  sectionCourseId: z.string().trim().min(1, "Choose a section course."),
  studentId: z
    .string()
    .trim()
    .regex(studentIdPattern, "Enter 8 digits for the student ID."),
  surname: z.string().trim().min(1, "Enter the surname.").max(80),
  yearLevel: z.coerce.number().int().min(1).max(6),
});

export const importCsvSchema = z.object({
  csv: z.string().min(1, "Choose a CSV file."),
});

export const previewRowSchema = z.object({
  errors: z.array(z.string()),
  line: z.number(),
  status: z.enum(["created", "updated", "failed", "skipped"]),
  studentId: z.string(),
});

export const dataRequestSchema = z.object({
  details: z
    .string()
    .trim()
    .min(10, "Enter the details. Use 10 characters or more.")
    .max(2000, "Keep the details to 2000 characters."),
  type: z.enum(dataRequestTypes),
});

export type StudentFormPayload = z.infer<typeof studentFormSchema>;
export type ImportCsvPayload = z.infer<typeof importCsvSchema>;
export type PreviewRow = z.infer<typeof previewRowSchema>;
export type DataRequestPayload = z.infer<typeof dataRequestSchema>;
