export type PlacementStageKey =
  | "pending_requirements"
  | "awaiting_clearance"
  | "cleared_to_start"
  | "active"
  | "on_hold"
  | "pending_completion_review"
  | "completed"
  | "cancelled"
  | "terminated";

export type ClearanceState =
  | "none"
  | "not_submitted"
  | "awaiting_review"
  | "returned"
  | "cleared";

export interface PlacementClearanceView {
  granted: boolean;
  reviewFeedback: string | null;
  reviewedAt: string | null;
  revision: number | null;
  state: ClearanceState;
  status: string | null;
  submittedAt: string | null;
}

export interface PlacementAttendanceView {
  actor: string;
  label: string;
  reason: string;
  unlocked: boolean;
}

export interface PlacementHoursView {
  approvedMinutes: number;
  carryOverMinutes: number;
  excessMinutes: number;
  officialMinutes: number;
  pendingMinutes: number;
  progressPercent: number | null;
  remainingMinutes: number | null;
  targetMinutes: number | null;
}

export interface PlacementBlocker {
  actor: string;
  detail: string;
  key: string;
  title: string;
}

export interface PlacementAction {
  href: string;
  label: string;
}

export interface PlacementDetailView {
  adviserName: string;
  attendance: PlacementAttendanceView;
  blockers: PlacementBlocker[];
  carryOverMinutes: number;
  clearance: PlacementClearanceView;
  companyName: string;
  completedAt: string | null;
  confirmedAt: string;
  deployedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  hours: PlacementHoursView;
  id: string;
  nextAction: PlacementAction | null;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  programCode: string;
  programName: string;
  schedule: string | null;
  sectionName: string | null;
  source: "portal" | "external";
  stageKey: PlacementStageKey;
  stageLabel: string;
  status: string;
  supervisorContact: string | null;
  supervisorName: string | null;
  today: string;
  workArrangement: string | null;
  workLocation: string | null;
}
