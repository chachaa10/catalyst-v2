import { z } from "zod";

export const bulkAssignDraftSchema = z
  .object({
    adviserId: z.string(),
    ids: z.array(z.string()),
    reason: z.string(),
  })
  .refine((value) => value.adviserId.trim() !== "", {
    message: "Select an adviser.",
    path: ["adviserId"],
  })
  .refine((value) => value.ids.length > 0, {
    message: "Select at least one section course.",
    path: ["ids"],
  })
  .refine((value) => value.reason.length <= 500, {
    message: "Keep the reason under 500 characters.",
    path: ["reason"],
  });

export const reassignDraftSchema = z
  .object({
    adviserId: z.string(),
    reason: z.string(),
  })
  .refine((value) => value.adviserId.trim() !== "", {
    message: "Choose an adviser.",
    path: ["adviserId"],
  })
  .refine((value) => value.reason.length <= 500, {
    message: "Keep the reason under 500 characters.",
    path: ["reason"],
  });
