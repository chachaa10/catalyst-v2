import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  DayComputation,
  TimeRecordStatus,
} from "@core/modules/ojt-records/domain/time-record";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

import type {
  RecordedAuditEvents,
  RecordedNoticeEvents,
} from "./recorded-events";

export interface TimePlacementView {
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

export interface TimeRecordRowView {
  breakMinutes: number;
  excessMinutes: number;
  renderedMinutes: number;
  reviewReason: string | null;
  reviewedAt: string | null;
  slug: string;
  status: TimeRecordStatus;
  submittedAt: string | null;
  timeIn: string;
  timeOut: string;
  updatedAt: string;
  workDate: string;
}

export type TimePrefillView = Pick<
  TimeRecordRowView,
  "breakMinutes" | "timeIn" | "timeOut" | "workDate"
>;

export interface TimeContextRead {
  dailyLimitMinutes: number;
  latestRecord: TimePrefillView | null;
  placement: TimePlacementView | null;
}

export interface TimeSaveInput {
  actorId: string;
  dailyLimitMinutes: number;
  days: readonly DayComputation[];
  entryId: string | null;
  excessExplanation: string;
  offScheduleExplanation: string;
  placementId: string;
  workDate: string;
}

export type SavedTimeRecordView = Pick<
  TimeRecordRowView,
  | "breakMinutes"
  | "excessMinutes"
  | "renderedMinutes"
  | "slug"
  | "timeIn"
  | "timeOut"
  | "workDate"
> & {
  offSchedule: boolean;
  status: string;
};

export interface TimeSaveResult extends RecordedAuditEvents {
  created: boolean;
  previous:
    | (Pick<
        TimeRecordRowView,
        "breakMinutes" | "renderedMinutes" | "timeIn" | "timeOut"
      > & { status: string })
    | null;
  records: SavedTimeRecordView[];
}

export interface TimeActionRecord
  extends
    RecordedAuditEvents,
    Pick<TimeRecordRowView, "slug" | "status" | "submittedAt" | "workDate"> {}

export interface TimeReviewCorrectionInput {
  readonly breakMinutes?: number | null;
  readonly endTime?: string | null;
  readonly renderedMinutes?: number | null;
  readonly startTime?: string | null;
  readonly status?: TimeRecordStatus | null;
  readonly timeIn?: string | null;
  readonly timeOut?: string | null;
  readonly workDate?: string | null;
}

export interface TimeReviewInput {
  readonly actor: Actor;
  readonly correction: TimeReviewCorrectionInput | null;
  readonly decision: "approve" | "correct" | "return";
  readonly reason: string;
  readonly slug: string;
}

export interface TimeReviewOutcome
  extends RecordedAuditEvents, RecordedNoticeEvents {
  readonly placementId: string;
  readonly record: TimeRecordRowView;
}

export interface TimeRecordRepositoryContract {
  readonly listPlacementRecords: (input: {
    placementId: string;
  }) => Effect.Effect<TimeRecordRowView[], OjtRecordsError>;
  readonly listWeek: (input: {
    actorId: string;
    placementId: string;
    weekEnd: string;
    weekStart: string;
  }) => Effect.Effect<TimeRecordRowView[], OjtRecordsError>;
  readonly readContext: (input: {
    actorId: string;
  }) => Effect.Effect<TimeContextRead, OjtRecordsError>;
  readonly reviewRecord: (
    input: TimeReviewInput
  ) => Effect.Effect<TimeReviewOutcome, OjtRecordsError>;
  readonly saveRecord: (
    input: TimeSaveInput
  ) => Effect.Effect<TimeSaveResult, OjtRecordsError>;
  readonly submitRecord: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<TimeActionRecord, OjtRecordsError>;
  readonly voidRecord: (input: {
    actorId: string;
    slug: string;
  }) => Effect.Effect<TimeActionRecord, OjtRecordsError>;
}

export class TimeRecordRepository extends Context.Service<
  TimeRecordRepository,
  TimeRecordRepositoryContract
>()("catalyst-v2/ojt-records/TimeRecordRepository") {}
