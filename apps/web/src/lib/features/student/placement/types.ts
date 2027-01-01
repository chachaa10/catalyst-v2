import type { OjtHoursSummary } from "@catalyst-v2/core/ojt-records";
import type {
  ClearanceState as CoreClearanceState,
  PlacementStageKey as CorePlacementStageKey,
  RecordsPlacementAction,
  RecordsPlacementAttendance,
  RecordsPlacementBlocker,
  RecordsPlacementClearance,
  StudentRecordsPlacementView,
} from "@catalyst-v2/core/placements";

export type PlacementStageKey = CorePlacementStageKey;

export type ClearanceState = CoreClearanceState;

export type PlacementClearanceView = RecordsPlacementClearance;

export type PlacementAttendanceView = RecordsPlacementAttendance;

export type PlacementHoursView = OjtHoursSummary;

export type PlacementBlocker = RecordsPlacementBlocker;

export type PlacementAction = RecordsPlacementAction;

export type PlacementDetailView = Omit<StudentRecordsPlacementView, "hours"> & {
  hours: PlacementHoursView;
};
