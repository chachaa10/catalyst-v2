import type { OvertimeAuthorizationRow } from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";

export type OvertimeStatusKey = OvertimeAuthorizationRow["status"];

export type OvertimeAuthorizationView = Pick<
  OvertimeAuthorizationRow,
  | "conditions"
  | "coveredFrom"
  | "coveredUntil"
  | "decidedAt"
  | "decidedByName"
  | "decisionReason"
  | "documentFileName"
  | "maxMinutes"
  | "submittedAt"
> & {
  key: string;
  statusKey: OvertimeStatusKey;
  statusLabel: string;
};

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

export interface OvertimeActionData extends ActionFailurePayload {
  submitted?: OvertimeSubmittedFeedback;
}
