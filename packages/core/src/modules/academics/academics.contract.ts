import { z } from "zod";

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

export const createSectionSchema = z.object({
  code: z.string().trim().min(1, "Enter a section code.").max(32),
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

export const reassignAdviserSchema = z.object({
  adviserId: z.string().trim().min(1, "Enter an adviser user ID."),
  reason: z.string().trim().max(500).default(""),
});

export type ReassignAdviserPayload = z.infer<typeof reassignAdviserSchema>;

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
