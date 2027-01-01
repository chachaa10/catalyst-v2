import type {
  StudentWarOverviewView,
  StudentWarSaveResult,
  StudentWarSubmitResult,
  StudentWarWeekView,
} from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";

export type {
  StudentWarDay,
  StudentWarHistoryEntry,
  StudentWarOverviewReady,
  StudentWarOverviewView,
  StudentWarWeekReady,
  StudentWarWeekView,
  WarJournalEntry,
  WarReportRecord,
} from "@catalyst-v2/core/ojt-records";

export type WarIndexRead =
  | { readonly kind: "error"; readonly message: string }
  | StudentWarOverviewView;

export type WarDetailRead =
  | { readonly kind: "error"; readonly message: string }
  | StudentWarWeekView;

export type WarSavedFeedback = StudentWarSaveResult & {
  readonly changes: readonly string[];
  readonly text: string;
  readonly title: string;
};

export type WarSubmittedFeedback = Omit<
  StudentWarSubmitResult,
  "unchangedContent"
> & {
  readonly changes: readonly string[];
  readonly text: string;
  readonly title: string;
};

export type WarSaveConsequence = WarSavedFeedback;

export type WarSubmitConsequence = WarSubmittedFeedback;

export interface WarActionData extends ActionFailurePayload {
  saved?: WarSavedFeedback;
  submitted?: WarSubmittedFeedback;
}
