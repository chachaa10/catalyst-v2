export type PlacementStatus = "active" | "completed" | "ended";

export const canEndPlacement = (status: PlacementStatus): boolean =>
  status === "active";

export const canOverrideCompletion = (employerDone: boolean): boolean =>
  employerDone;
