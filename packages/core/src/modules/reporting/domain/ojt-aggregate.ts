export const placementStatuses = ["active", "completed", "ended"] as const;

export type PlacementStatus = (typeof placementStatuses)[number];

export const isPlacementStatus = (value: string): value is PlacementStatus =>
  placementStatuses.some((status) => status === value);

export interface OjtAggregateFilter {
  programId?: string | null;

  status?: PlacementStatus | null;
  termId?: string | null;
}

export interface OjtStatusTotals {
  active: number;
  completed: number;
  ended: number;
  placements: number;

  recordedMinutes: number;
}

export interface OjtProgramRow extends OjtStatusTotals {
  programCode: string;
  programId: string;

  targetMinutes: number | null;
}

export interface OjtTermRow extends OjtStatusTotals {
  termCode: string;
  termId: string;
}

export interface OjtAggregate {
  byProgram: OjtProgramRow[];
  byTerm: OjtTermRow[];
  totals: OjtStatusTotals;
}
