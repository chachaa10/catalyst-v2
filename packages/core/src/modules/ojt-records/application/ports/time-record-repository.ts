import type { DayComputation } from "@core/modules/ojt-records/domain/time-record";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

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
	status: string;
	submittedAt: string | null;
	timeIn: string;
	timeOut: string;
	updatedAt: string;
	workDate: string;
}

export interface TimePrefillView {
	breakMinutes: number;
	timeIn: string;
	timeOut: string;
	workDate: string;
}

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

export interface SavedTimeRecordView {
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

export interface TimeSaveResult {
	created: boolean;
	previous: {
		breakMinutes: number;
		renderedMinutes: number;
		status: string;
		timeIn: string;
		timeOut: string;
	} | null;
	records: SavedTimeRecordView[];
}

export interface TimeActionRecord {
	slug: string;
	status: string;
	submittedAt: string | null;
	workDate: string;
}

export interface TimeRecordRepositoryContract {
	readonly listWeek: (input: {
		actorId: string;
		placementId: string;
		weekEnd: string;
		weekStart: string;
	}) => Effect.Effect<TimeRecordRowView[], AppError>;
	readonly readContext: (input: {
		actorId: string;
	}) => Effect.Effect<TimeContextRead, AppError>;
	readonly saveRecord: (
		input: TimeSaveInput
	) => Effect.Effect<TimeSaveResult, AppError>;
	readonly submitRecord: (input: {
		actorId: string;
		slug: string;
	}) => Effect.Effect<TimeActionRecord, AppError>;
	readonly voidRecord: (input: {
		actorId: string;
		slug: string;
	}) => Effect.Effect<TimeActionRecord, AppError>;
}

export class TimeRecordRepository extends Context.Service<
	TimeRecordRepository,
	TimeRecordRepositoryContract
>()("catalyst-v2/ojt-records/TimeRecordRepository") {}
