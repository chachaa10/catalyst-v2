export interface CreditSummaryView {
  actualMinutes: number;
  approvedOvertimeMinutes: number;
  authorizedOvertimeMinutes: number;
  blockedReason: string | null;
  canRecord: boolean;
  carryOverMinutes: number;
  companyName: string;
  creditCeilingMinutes: number | null;
  creditWithheldMinutes: number;
  deniedOvertimeMinutes: number;
  excessMinutes: number;
  officialMinutes: number;
  pefThresholdMinutes: number | null;
  pefUnlocked: boolean;
  pendingOvertimeMinutes: number;
  positionTitle: string;
  programCode: string;
  programName: string;
  progressPercent: number | null;
  regularMinutes: number;
  remainingMinutes: number | null;
  statusLabel: string;
  targetMinutes: number | null;
  verifiedMinutes: number;
}

export type CreditPageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: CreditSummaryView };
