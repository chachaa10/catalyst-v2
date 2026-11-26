/**
 * The Admin OJT view from ADM-WF-004.
 * It holds totals only. It shows no student row, no student name, and no file.
 * The Admin uses the roster for account and enrollment work.
 */
export interface OjtAggregateFilter {
  programId?: string | null;
  termId?: string | null;
}

export interface OjtStatusTotals {
  active: number;
  completed: number;
  ended: number;
  placements: number;
  /** The minutes from the recorded signed WARs of these placements. */
  recordedMinutes: number;
}

export interface OjtProgramRow extends OjtStatusTotals {
  programCode: string;
  programId: string;
  /** The current target. `null` means the school did not confirm it. */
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
