import type { PermissionAction } from "@catalyst-v2/core/identity";
import type { CompanyDecision } from "@catalyst-v2/core/organizations";
import { z } from "zod";

export const companyDecisionFormSchema = z
  .object({
    decision: z.enum(["approve", "reject", "suspend", "reinstate"]),
    reason: z.string().trim().max(500),
  })
  .superRefine(({ decision, reason }, context) => {
    if (
      (decision === "suspend" || decision === "reinstate") &&
      reason.length === 0
    ) {
      context.addIssue({
        code: "custom",
        message: "Enter a reason for the decision.",
        path: ["reason"],
      });
    }
  });

export type CompanyDecisionForm = typeof companyDecisionFormSchema;

/** One button on the decision panel. A reason-bound action opens the dialog. */
export interface DecisionOption {
  action: PermissionAction;
  decision: CompanyDecision;
  label: string;
  reason: "none" | "required";
}
