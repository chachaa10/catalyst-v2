import { z } from "zod";

import { normalizeSectionCode, sectionYearLevel } from "./domain/academics";

export const termStates = ["planned", "active", "closed"] as const;
export type TermState = (typeof termStates)[number];

export const termStateSchema = z.enum(termStates);

export const createTermSchema = z.object({
  code: z.string().trim().min(1, "Enter a term code.").max(32),
  endsAt: z.string().min(1, "Enter an end date."),
  name: z.string().trim().min(1, "Enter a term name.").max(120),
  startsAt: z.string().min(1, "Enter a start date."),
  state: termStateSchema.default("planned"),
});

export type CreateTermPayload = z.infer<typeof createTermSchema>;

export const setTermStateSchema = z.object({
  note: z.string().trim().max(500).default(""),
  state: termStateSchema,
});

export type SetTermStatePayload = z.infer<typeof setTermStateSchema>;

export const updateTermSchema = z
  .object({
    code: z.string().trim().min(1, "Enter a term code.").max(32),
    endsAt: z.string().min(1, "Enter an end date."),
    name: z.string().trim().min(1, "Enter a term name.").max(120),
    startsAt: z.string().min(1, "Enter a start date."),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: "The end date must be after the start date.",
    path: ["endsAt"],
  });

export type UpdateTermPayload = z.infer<typeof updateTermSchema>;

const sectionCodeSchema = z
  .string()
  .trim()
  .min(1, "Enter a section code.")
  .max(32)
  .transform(normalizeSectionCode)
  .refine((code) => sectionYearLevel(code) !== null, {
    message:
      "Use the program code, year level, and section letter. Example: BSIS4A.",
  });

export const updateSectionSchema = z.object({
  code: sectionCodeSchema,
});

export type UpdateSectionPayload = z.infer<typeof updateSectionSchema>;

export const archiveRecordSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Enter a reason for the change.")
    .max(500, "Keep the reason under 500 characters."),
});

export const restoreRecordSchema = z.object({
  reason: z.string().trim().max(500).default("Restored by an admin."),
});

export const createSectionSchema = z.object({
  code: sectionCodeSchema,
  programCode: z.string().trim().min(1, "Select a program."),
  termCode: z.string().trim().min(1, "Select a term."),
});

export type CreateSectionPayload = z.infer<typeof createSectionSchema>;

export const createSectionCourseSchema = z.object({
  adviserId: z.string().trim().min(1, "Enter an adviser user ID."),
  courseCode: z.string().trim().min(1, "Select a practicum course."),
  sectionId: z.string().trim().min(1, "Select a section."),
});

export type CreateSectionCoursePayload = z.infer<
  typeof createSectionCourseSchema
>;

export const assignSectionCourseSchema = z.object({
  sectionCourseId: z.string().trim().min(1, "Select a section course."),
});

export type AssignSectionCoursePayload = z.infer<
  typeof assignSectionCourseSchema
>;

export const reassignAdviserSchema = z.object({
  adviserId: z.string().trim().min(1, "Enter an adviser user ID."),
  reason: z.string().trim().max(500).default(""),
});

export type ReassignAdviserPayload = z.infer<typeof reassignAdviserSchema>;

export const bulkReassignAdvisersSchema = z.object({
  adviserId: z.string().trim().min(1, "Select an adviser."),
  ids: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one section course.")
    .max(200, "Select 200 section courses or fewer."),
  reason: z.string().trim().max(500).default(""),
});

export type BulkReassignAdvisersPayload = z.infer<
  typeof bulkReassignAdvisersSchema
>;

export const permissionCatalog = {
  actions: ["read", "write"],
  resources: ["terms", "sections", "section-courses", "catalog", "permissions"],
} as const;

export type PermissionResource = (typeof permissionCatalog.resources)[number];
export type PermissionAction = (typeof permissionCatalog.actions)[number];

export const savePermissionsSchema = z.object({
  grants: z
    .array(
      z.object({
        action: z.string().trim().min(1),
        allowed: z.boolean(),
        resource: z.string().trim().min(1),
        role: z.string().trim().min(1),
      })
    )
    .min(1, "Provide at least one grant.")
    .max(200),
});

export type SavePermissionsPayload = z.infer<typeof savePermissionsSchema>;

export const setProgramOjtStartSchema = z.object({
  ojtStartYear: z.coerce
    .number()
    .refine((value) => value === 3 || value === 4, {
      message: "Select 3rd year or 4th year.",
    }),
});

export type SetProgramOjtStartPayload = z.infer<
  typeof setProgramOjtStartSchema
>;

export const updateCourseHoursSchema = z.object({
  hours: z.coerce
    .number()
    .min(1, "Enter the hours.")
    .max(1000, "Keep the hours at 1000 or fewer.")
    .refine((value) => Number.isInteger(value), {
      message: "The hours must be a whole number.",
    }),
});

export type UpdateCourseHoursPayload = z.infer<typeof updateCourseHoursSchema>;

export const addHolidaySchema = z.object({
  date: z.string().min(1, "Enter a date."),
  name: z
    .string()
    .trim()
    .min(1, "Enter the holiday name.")
    .max(120, "Keep the name under 120 characters."),
  termId: z.string().trim().min(1, "Select a term."),
});

export type AddHolidayPayload = z.infer<typeof addHolidaySchema>;

export const removeHolidaySchema = z.object({
  id: z.string().trim().min(1, "Select a holiday."),
});

export type RemoveHolidayPayload = z.infer<typeof removeHolidaySchema>;
