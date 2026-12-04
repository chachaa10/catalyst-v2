export type PlacementStatus = "active" | "completed" | "ended";

export const canEndPlacement = (status: PlacementStatus) => status === "active";

export interface EvaluationFacts {
  evaluatorRole: string;
  id: string;
  status: string;
}
