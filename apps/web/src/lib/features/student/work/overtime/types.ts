export type OvertimeStatusKey = "approved" | "denied" | "pending";

export interface OvertimeAuthorizationView {
  conditions: string | null;
  coveredFrom: string;
  coveredUntil: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  decisionReason: string | null;
  documentFileName: string | null;
  key: string;
  maxMinutes: number | null;
  statusKey: OvertimeStatusKey;
  statusLabel: string;
  submittedAt: string;
}

export interface OvertimePageView {
  authorizations: OvertimeAuthorizationView[];
  blockedReason: string | null;
  canSubmit: boolean;
  companyName: string;
  positionTitle: string;
  submissionKey: string;
}

export type OvertimePageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: OvertimePageView };

export interface OvertimeSubmittedFeedback {
  coveredFrom: string;
  coveredUntil: string | null;
  maxMinutes: number | null;
  text: string;
  title: string;
}

export interface OvertimeActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  submitted?: OvertimeSubmittedFeedback;
}
