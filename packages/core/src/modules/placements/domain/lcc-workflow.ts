export const clearanceEvidenceKinds = [
  "company_acceptance",
  "memorandum_of_agreement",
  "statement_of_co_responsibility",
] as const;

export type ClearanceEvidenceKind = (typeof clearanceEvidenceKinds)[number];

export const clearanceEvidenceLabels: Record<ClearanceEvidenceKind, string> = {
  company_acceptance: "Company acceptance form",
  memorandum_of_agreement: "MOA",
  statement_of_co_responsibility: "SCR",
};

export const clearanceDecisions = ["clear", "return"] as const;

export type ClearanceDecision = (typeof clearanceDecisions)[number];

export const clearanceStatuses = ["pending", "cleared", "cancelled"] as const;

export type ClearanceStatus = (typeof clearanceStatuses)[number];

export const clearanceSubmissionDecisions = [
  "in_review",
  "returned",
  "cleared",
] as const;

export type ClearanceSubmissionDecision =
  (typeof clearanceSubmissionDecisions)[number];

export const acceptsClearanceSubmission = (
  status: ClearanceSubmissionDecision | null
) => status === null || status === "returned";

export const clearanceDecisionIsComplete = (input: {
  decision: ClearanceDecision;
  endsAt: Date | null;
  reason: string;
  startsAt: Date | null;
  supervisorName: string;
}) => {
  if (input.decision === "return") {
    return input.reason.trim().length >= 5
      ? null
      : "Write a reason with 5 characters or more.";
  }

  if (!input.startsAt || !input.endsAt) {
    return "Enter the start and end dates from the acceptance form.";
  }

  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    return "The end date must follow the start date.";
  }

  return input.supervisorName.trim().length > 0
    ? null
    : "Enter the supervisor name from the acceptance form.";
};

export type ClearanceDecisionProblemReason =
  | "reason_too_short"
  | "clearance_dates_required"
  | "clearance_end_after_start"
  | "clearance_supervisor_required";

export const clearanceDecisionProblemReason = (input: {
  decision: ClearanceDecision;
  endsAt: Date | null;
  reason: string;
  startsAt: Date | null;
  supervisorName: string;
}): ClearanceDecisionProblemReason | null => {
  if (input.decision === "return") {
    return input.reason.trim().length >= 5 ? null : "reason_too_short";
  }

  if (!input.startsAt || !input.endsAt) {
    return "clearance_dates_required";
  }

  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    return "clearance_end_after_start";
  }

  return input.supervisorName.trim().length > 0
    ? null
    : "clearance_supervisor_required";
};
