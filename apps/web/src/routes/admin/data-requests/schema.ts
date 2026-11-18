import { z } from "zod";

/**
 * A decision carries the action taken and the reason.
 * The reason comes from the confirmation dialog.
 */
export const dataRequestDecisionSchema = z.object({
  actionTaken: z
    .string()
    .trim()
    .min(3, "State the action taken.")
    .max(200, "Keep the action taken to 200 characters."),
  decision: z.enum(["approved", "rejected"], "Choose approve or reject."),
  id: z.string().trim().min(1, "Choose a request."),
  reason: z
    .string()
    .trim()
    .min(10, "Add at least 10 characters of reason.")
    .max(500, "Keep the reason to 500 characters."),
});

export type DataRequestDecisionForm = typeof dataRequestDecisionSchema;

export type DataRequestChoice = "approved" | "rejected";
