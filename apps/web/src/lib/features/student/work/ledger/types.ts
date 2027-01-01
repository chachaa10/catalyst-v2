import type {
  LedgerDepartmentPeriod,
  LedgerPlacementFacts,
} from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";

export type LedgerFactsView = Omit<LedgerPlacementFacts, "studentId">;

export type LedgerDepartmentPeriodView = Omit<
  LedgerDepartmentPeriod,
  "notes"
> & {
  key: string;
  notes: string | null;
};

export interface LedgerView {
  creditEffectMinutes: 0;
  departmentPeriods: LedgerDepartmentPeriodView[];
  facts: LedgerFactsView;
  privateDetails: string | null;
}

export type LedgerPageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: LedgerView };

export interface LedgerSavedFeedback {
  changes: string[];
  text: string;
  title: string;
}

export interface LedgerActionData extends ActionFailurePayload {
  saved?: LedgerSavedFeedback;
}
