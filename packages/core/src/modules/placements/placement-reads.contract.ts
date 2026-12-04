import { z } from "zod";

import { ojtTemplateKinds } from "./domain/ojt-template";

export const ojtTemplateKindSchema = z.enum(ojtTemplateKinds);

export const placementIdQuerySchema = z.object({
  placementId: z.string().trim().min(1),
});

export const reportIdQuerySchema = z.object({
  reportId: z.string().trim().min(1),
});

export const openTemplateSchema = z.object({
  kind: ojtTemplateKindSchema,
});

export const publishTemplateSchema = z.object({
  documentId: z.string().trim().min(1, "Attach the template file."),
  instructions: z
    .string()
    .trim()
    .min(10, "Write the instructions with 10 characters or more.")
    .max(2000),
  kind: ojtTemplateKindSchema,
  sectionCourseId: z.string().trim().min(1),
});

export type OpenTemplatePayload = z.infer<typeof openTemplateSchema>;

export type PublishTemplatePayload = z.infer<typeof publishTemplateSchema>;

export const postAnnouncementSchema = z.object({
  body: z
    .string()
    .trim()
    .min(10, "Write the notice with 10 characters or more.")
    .max(2000),
  endsAt: z.string().trim().optional(),
  sectionCourseId: z.string().trim().min(1),
  title: z
    .string()
    .trim()
    .min(3, "Write a title with 3 characters or more.")
    .max(120),
});

export const updateAnnouncementSchema = z.object({
  announcementId: z.string().trim().min(1),
  body: z.string().trim().min(10).max(2000).optional(),
  endsAt: z.string().trim().nullable().optional(),
  title: z.string().trim().min(3).max(120).optional(),
});

export const removeAnnouncementSchema = z.object({
  announcementId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Write a reason with 5 characters or more.")
    .max(500),
});

export type PostAnnouncementPayload = z.infer<typeof postAnnouncementSchema>;

export type RemoveAnnouncementPayload = z.infer<
  typeof removeAnnouncementSchema
>;

export type UpdateAnnouncementPayload = z.infer<
  typeof updateAnnouncementSchema
>;

export const reassignPlacementAdviserSchema = z.object({
  adviserId: z.string().trim().min(1, "Choose the new adviser."),
  placementId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Write a reason with 5 characters or more.")
    .max(500),
});

export const warSubmissionsQuerySchema = z.object({
  reportId: z.string().trim().min(1),
});

export type ReassignPlacementAdviserPayload = z.infer<
  typeof reassignPlacementAdviserSchema
>;
