import type {
  SavedTimeRecordView,
  TimeDayView,
  TimePlacementView,
  TimePrefillView,
  TimeRecordRowView,
  TimeWorkspaceReady,
} from "@catalyst-v2/core/ojt-records";

import type { ActionFailurePayload } from "#lib/action-payload.ts";

export type TimeRecordData = Omit<TimeRecordRowView, "status"> & {
  status: string;
};

export type TimePlacementData = TimePlacementView;

export type TimePrefillData = TimePrefillView;

export type TimeDayData = Omit<TimeDayView, "records"> & {
  records: TimeRecordData[];
};

export type TimeWorkspaceReadyData = Omit<
  TimeWorkspaceReady,
  "days" | "latestRecord" | "placement" | "selectedRecord"
> & {
  days: TimeDayData[];
  latestRecord: TimePrefillData | null;
  placement: TimePlacementData;
  selectedRecord: TimeRecordData | null;
};

export type SavedTimeRecordData = SavedTimeRecordView;

export interface TimeSaveConsequence {
  changes: string[];
  entryId: string | null;
  records: SavedTimeRecordData[];
  text: string;
  title: string;
  workDate: string;
}

export type TimeSaveData = TimeSaveConsequence;

export interface TimeSubmitConsequence {
  slug: string;
  status: string;
  text: string;
  title: string;
  workDate: string;
}

export type TimeSubmitData = TimeSubmitConsequence;

export interface TimeActionData extends ActionFailurePayload {
  saved?: TimeSaveData;
  submitted?: TimeSubmitData;
}
