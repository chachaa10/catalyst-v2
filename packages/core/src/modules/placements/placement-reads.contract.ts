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
