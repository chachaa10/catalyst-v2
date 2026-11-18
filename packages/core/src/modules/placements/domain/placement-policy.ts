export type PlacementStatus = "active" | "completed" | "ended";

export const canEndPlacement = (status: PlacementStatus): boolean =>
  status === "active";

export const canMovePlacement = (status: PlacementStatus): boolean =>
  status === "active";

export const canReopenEvaluation = (status: string): boolean =>
  status === "submitted";

export const canCompletePlacement = (status: PlacementStatus): boolean =>
  status === "active";

/** One evaluation row, reduced to what the completion guard reads. */
export interface EvaluationFacts {
  evaluatorRole: string;
  id: string;
  status: string;
}

/**
 * The evidence that a completion needs.
 * The guard result goes into the audit row, so a reader sees why the action ran.
 */
export interface CompletionGuardResult {
  adviserEvaluationId: string | null;
  approvedHours: number;
  courseHours: number;
  employerEvaluationId: string | null;
  /** The approved hours reach the course hours. */
  hoursMet: boolean;
  /** Both evaluations are submitted and the hours are met. */
  passed: boolean;
}

const submittedId = (
  evaluations: readonly EvaluationFacts[],
  role: string
): string | null =>
  evaluations.find(
    (evaluation) =>
      evaluation.evaluatorRole === role && evaluation.status === "submitted"
  )?.id ?? null;

/**
 * The completion override needs both evaluations and the approved hours.
 * A gap blocks the action. The admin cannot override a missing signature.
 */
export const checkCompletionGuard = (input: {
  approvedHours: number;
  courseHours: number;
  evaluations: readonly EvaluationFacts[];
}): CompletionGuardResult => {
  const employerEvaluationId = submittedId(input.evaluations, "employer");
  const adviserEvaluationId = submittedId(input.evaluations, "adviser");
  const hoursMet = input.approvedHours >= input.courseHours;
  return {
    adviserEvaluationId,
    approvedHours: input.approvedHours,
    courseHours: input.courseHours,
    employerEvaluationId,
    hoursMet,
    passed:
      employerEvaluationId !== null && adviserEvaluationId !== null && hoursMet,
  };
};
