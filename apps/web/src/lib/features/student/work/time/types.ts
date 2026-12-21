export interface TimeRecordData {
  breakMinutes: number;
  excessMinutes: number;
  renderedMinutes: number;
  reviewReason: string | null;
  reviewedAt: string | null;
  slug: string;
  status: string;
  submittedAt: string | null;
  timeIn: string;
  timeOut: string;
  updatedAt: string;
  workDate: string;
}

export interface TimePlacementData {
  adviserName: string | null;
  companyName: string;
  id: string;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  schedule: string | null;
  slug: string;
  status: string;
}

export interface TimePrefillData {
  breakMinutes: number;
  timeIn: string;
  timeOut: string;
  workDate: string;
}

export interface TimeDayData {
  date: string;
  excessMinutes: number;
  isFuture: boolean;
  isToday: boolean;
  offSchedule: boolean;
  records: TimeRecordData[];
  totalRenderedMinutes: number;
}

export interface TimeWorkspaceReadyData {
  blockedReason: string | null;
  canEdit: boolean;
  dailyLimitMinutes: number;
  days: TimeDayData[];
  kind: "ready";
  latestRecord: TimePrefillData | null;
  nextWeek: string;
  placement: TimePlacementData;
  prevWeek: string;
  scheduledWeekdays: readonly number[];
  selectedDate: string;
  selectedRecord: TimeRecordData | null;
  today: string;
  usualSchedule: { endTime: string; startTime: string } | null;
  weekApprovedMinutes: number;
  weekEnd: string;
  weekNumber: number | null;
  weekStart: string;
  weekTotalMinutes: number;
}

export interface SavedTimeRecordData {
  breakMinutes: number;
  excessMinutes: number;
  offSchedule: boolean;
  renderedMinutes: number;
  slug: string;
  status: string;
  timeIn: string;
  timeOut: string;
  workDate: string;
}

export interface TimeSaveData {
  changes: string[];
  entryId: string | null;
  records: SavedTimeRecordData[];
  text: string;
  title: string;
  workDate: string;
}

export interface TimeSubmitData {
  slug: string;
  status: string;
  text: string;
  title: string;
  workDate: string;
}

export interface TimeActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  saved?: TimeSaveData;
  submitted?: TimeSubmitData;
}
