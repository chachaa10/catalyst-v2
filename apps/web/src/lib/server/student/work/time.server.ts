import type { Actor } from "@catalyst-v2/core/identity";
import {
	formatClockTime,
	isValidDateOnly,
	readTimeWorkspace,
	saveTimeRecord,
	startOfWeekDateOnly,
	submitTimeRecord,
	timeEntrySchema,
	timeRecordActionSchema,
	voidTimeRecord,
} from "@catalyst-v2/core/ojt-records";
import type {
	SavedTimeRecordView,
	TimeWorkspaceView,
} from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import {
	formatStudentDate,
	formatStudentDateTime,
} from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
	failureOf,
	rawTextOf,
	rawTextsOf,
	trimmedTextOf,
} from "./form.server.ts";

export type TimePageRead =
	| { readonly kind: "error"; readonly message: string }
	| TimeWorkspaceView;

export interface TimeSaveConsequence {
	readonly changes: string[];
	readonly entryId: string | null;
	readonly records: SavedTimeRecordView[];
	readonly text: string;
	readonly title: string;
	readonly workDate: string;
}

export interface TimeSubmitConsequence {
	readonly slug: string;
	readonly status: string;
	readonly text: string;
	readonly title: string;
	readonly workDate: string;
}

export interface TimeVoidSuccess {
	readonly dateLabel: string;
	readonly redirectTo: string;
	readonly slug: string;
	readonly workDate: string;
}

type Failure = {
	readonly error: string;
	readonly fieldErrors?: Record<string, string>;
	readonly intent: string;
};

export type TimeOutcome<T> =
	| { readonly ok: true; readonly value: T }
	| { readonly failure: Failure; readonly ok: false; readonly status: number };

const entryLabels: Record<string, string> = {
	breakMinutes: "break minutes",
	endTime: "end time",
	entryId: "time record",
	excessExplanation: "excess time explanation",
	intervals: "work intervals",
	mode: "entry type",
	offScheduleExplanation: "off-schedule explanation",
	startTime: "start time",
	workDate: "work date",
};

const timeLabel = (workDate: string) => formatStudentDate(workDate);

const recordSummary = (record: SavedTimeRecordView) =>
	`${timeLabel(record.workDate)} ${record.timeIn}–${record.timeOut}, break ${record.breakMinutes} min, net ${record.renderedMinutes} min`;

const consequenceNotes = (records: readonly SavedTimeRecordView[]) => {
	const notes: string[] = [];

	for (const record of records) {
		if (record.excessMinutes > 0) {
			notes.push(
				`${record.excessMinutes} min of excess time on ${timeLabel(record.workDate)} is withheld until your adviser authorizes it.`
			);
		}

		if (record.offSchedule) {
			notes.push(
				`${timeLabel(record.workDate)} is outside your approved schedule and is flagged for adviser review.`
			);
		}
	}

	return notes;
};

const decodeIntervals = (formData: FormData) => {
	const starts = rawTextsOf(formData, "intervalStart");
	const ends = rawTextsOf(formData, "intervalEnd");
	const count = Math.max(starts.length, ends.length);
	const intervals: { end: string; start: string }[] = [];

	for (let index = 0; index < count; index += 1) {
		intervals.push({
			end: (ends[index] ?? "").trim(),
			start: (starts[index] ?? "").trim(),
		});
	}

	return intervals;
};

export const readTimePage = async (input: {
	actor: Actor;
	date: string | null;
	week: string | null;
}): Promise<TimePageRead> => {
	const result = await runServerEffect(
		readTimeWorkspace({
			actor: input.actor,
			date: input.date,
			week: input.week,
		})
	);

	if (!result.ok) {
		return { kind: "error", message: diagnose(result.error).message };
	}

	return result.value;
};

export const saveTimeFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<TimeOutcome<TimeSaveConsequence>> => {
	const { formData } = input;
	const modeRaw = trimmedTextOf(formData, "mode");
	const mode = modeRaw === "intervals" ? "intervals" : "simple";
	const entryId = trimmedTextOf(formData, "entryId");
	const breakRaw = trimmedTextOf(formData, "breakMinutes");
	const raw: Record<string, unknown> = {
		excessExplanation: rawTextOf(formData, "excessExplanation"),
		mode: modeRaw,
		offScheduleExplanation: rawTextOf(formData, "offScheduleExplanation"),
		workDate: trimmedTextOf(formData, "workDate"),
	};

	if (entryId.length > 0) {
		raw.entryId = entryId;
	}

	if (modeRaw === "simple") {
		raw.startTime = trimmedTextOf(formData, "startTime");
		raw.endTime = trimmedTextOf(formData, "endTime");
		raw.breakMinutes = breakRaw.length === 0 ? "0" : breakRaw;
		raw.intervals = [];
	} else if (modeRaw === "intervals") {
		raw.intervals = decodeIntervals(formData);
	}

	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(timeEntrySchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return { ...failureOf(decoded.error, "save", entryLabels), ok: false };
	}

	const decodedEntryId = decoded.value.entryId?.trim() ?? "";
	const result = await runServerEffect(
		saveTimeRecord({
			actor: input.actor,
			breakMinutes: decoded.value.breakMinutes ?? null,
			endTime: decoded.value.endTime ?? null,
			...(decodedEntryId.length > 0 ? { entryId: decodedEntryId } : {}),
			excessExplanation: decoded.value.excessExplanation ?? "",
			intervals: decoded.value.intervals,
			mode: decoded.value.mode,
			offScheduleExplanation: decoded.value.offScheduleExplanation ?? "",
			startTime: decoded.value.startTime ?? null,
			workDate: decoded.value.workDate,
		})
	);

	if (!result.ok) {
		return { ...failureOf(result.error, "save"), ok: false };
	}

	const { created, previous, records } = result.value;
	const first = records[0];
	const workDate = first?.workDate ?? decoded.value.workDate;
	const notes = consequenceNotes(records);
	const title = created
		? records.length > 1
			? "Draft saved as two records"
			: "Draft saved"
		: "Time record updated";
	const changes: string[] = [];

	if (created) {
		const summary =
			records.length > 1
				? `Saved ${records.length} draft records: ${records.map(recordSummary).join(" and ")}.`
				: `Draft saved for ${first === undefined ? timeLabel(workDate) : recordSummary(first)}.`;
		const value: TimeSaveConsequence = {
			changes: notes,
			entryId: first?.slug ?? null,
			records,
			text: summary,
			title,
			workDate,
		};

		return { ok: true, value };
	}

	if (first !== undefined && previous !== null) {
		if (previous.timeIn !== first.timeIn) {
			changes.push(`Start time: ${previous.timeIn} → ${first.timeIn}`);
		}

		if (previous.timeOut !== first.timeOut) {
			changes.push(`End time: ${previous.timeOut} → ${first.timeOut}`);
		}

		if (previous.breakMinutes !== first.breakMinutes) {
			changes.push(
				`Break minutes: ${previous.breakMinutes} → ${first.breakMinutes}`
			);
		}

		if (previous.renderedMinutes !== first.renderedMinutes) {
			changes.push(
				`Rendered minutes: ${previous.renderedMinutes} → ${first.renderedMinutes}`
			);
		}
	}

	const unchanged = changes.length === 0;
	const allChanges = [...changes, ...notes];
	const text = unchanged
		? `No time values changed. The record for ${timeLabel(workDate)} stays at ${first?.renderedMinutes ?? 0} net minutes.`
		: `Time record for ${timeLabel(workDate)} updated.`;
	const value: TimeSaveConsequence = {
		changes: allChanges,
		entryId: first?.slug ?? null,
		records,
		text,
		title: unchanged ? "No changes" : "Time record updated",
		workDate,
	};

	return { ok: true, value };
};

export const submitTimeFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<TimeOutcome<TimeSubmitConsequence>> => {
	const raw = {
		slug: trimmedTextOf(input.formData, "slug"),
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(timeRecordActionSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return { ...failureOf(decoded.error, "submit", entryLabels), ok: false };
	}

	const result = await runServerEffect(
		submitTimeRecord({ actor: input.actor, slug: decoded.value.slug })
	);

	if (!result.ok) {
		return { ...failureOf(result.error, "submit"), ok: false };
	}

	const dateLabel = timeLabel(result.value.workDate);
	const submittedLabel =
		result.value.submittedAt === null
			? ""
			: ` Submitted at ${formatStudentDateTime(result.value.submittedAt)}.`;
	const value: TimeSubmitConsequence = {
		slug: result.value.slug,
		status: result.value.status,
		text: `Time record for ${dateLabel} is now submitted and waiting for adviser review.${submittedLabel} The record is locked while your adviser reviews it.`,
		title: "Submitted for adviser review",
		workDate: result.value.workDate,
	};

	return { ok: true, value };
};

export const voidTimeFromForm = async (input: {
	actor: Actor;
	formData: FormData;
}): Promise<TimeOutcome<TimeVoidSuccess>> => {
	const raw = {
		date: trimmedTextOf(input.formData, "date"),
		slug: trimmedTextOf(input.formData, "slug"),
		week: trimmedTextOf(input.formData, "week"),
	};
	const decoded = await runServerEffect(
		Schema.decodeUnknownEffect(timeRecordActionSchema, { errors: "all" })(raw)
	);

	if (!decoded.ok) {
		return { ...failureOf(decoded.error, "void", entryLabels), ok: false };
	}

	const result = await runServerEffect(
		voidTimeRecord({ actor: input.actor, slug: decoded.value.slug })
	);

	if (!result.ok) {
		return { ...failureOf(result.error, "void"), ok: false };
	}

	const requestedWeek = decoded.value.week ?? "";
	const weekStart =
		isValidDateOnly(requestedWeek) && requestedWeek.length > 0
			? startOfWeekDateOnly(requestedWeek)
			: startOfWeekDateOnly(result.value.workDate);
	const redirectTo = `/student/time-records?week=${weekStart}&date=${result.value.workDate}`;
	const value: TimeVoidSuccess = {
		dateLabel: timeLabel(result.value.workDate),
		redirectTo,
		slug: result.value.slug,
		workDate: result.value.workDate,
	};

	return { ok: true, value };
};

export const timeDisplayClock = (minutes: number) => formatClockTime(minutes);
