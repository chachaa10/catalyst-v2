export type PlacementStatus = "active" | "completed" | "ended";

export const canEndPlacement = (status: PlacementStatus): boolean =>
  status === "active";

export const canMovePlacement = (status: PlacementStatus): boolean =>
  status === "active";

/** One evaluation row, reduced to what the completion guard reads. */
export interface EvaluationFacts {
  evaluatorRole: string;
  id: string;
  status: string;
}
