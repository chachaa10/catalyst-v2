import {
	formatStudentDate,
	formatStudentMinutes,
} from "#lib/features/student/format.ts";

import type { StatusTone } from "#lib/components/app/types.ts";

const statusLabels: Record<string, string> = {
	approved: "Approved",
	draft: "Draft",
	needs_revision: "Needs revision",
	none: "Not started",
	rejected: "Rejected",
	submitted: "Submitted",
};

const timeStatusLabels: Record<string, string> = {
	approved: "Approved",
	draft: "Draft",
	needs_revision: "Needs revision",
	rejected: "Rejected",
	submitted: "Submitted",
	voided: "Voided",
};

const historyLabels: Record<string, string> = {
	"weekly_report.draft": "Draft generated",
	"weekly_report.draft_save": "Draft saved",
	"weekly_report.record": "Approved for credit",
	"weekly_report.reject": "Rejected",
	"weekly_report.rejected": "Rejected",
	"weekly_report.return": "Returned for revision",
	"weekly_report.submit": "Signed report submitted",
};

export const reportStatusLabel = (status: string) =>
	statusLabels[status] ?? "Not started";

export const timeStatusLabel = (status: string) =>
	timeStatusLabels[status] ?? status;

export const reportStatusTone = (status: string): StatusTone => {
	if (status === "approved") {
		return "success";
	}

	if (status === "submitted") {
		return "active";
	}

	if (status === "needs_revision") {
		return "attention";
	}

	if (status === "rejected") {
		return "danger";
	}

	return "neutral";
};

export const timeStatusTone = (status: string): StatusTone => {
	if (status === "approved") {
		return "success";
	}

	if (status === "submitted") {
		return "active";
	}

	if (status === "needs_revision") {
		return "attention";
	}

	if (status === "rejected" || status === "voided") {
		return "danger";
	}

	return "neutral";
};

export const historyEventLabel = (action: string) =>
	historyLabels[action] ?? action;

export const formatWeekRange = (weekStart: string, weekEnd: string) =>
	`${formatStudentDate(weekStart)} – ${formatStudentDate(weekEnd)}`;

export const minuteLabel = formatStudentMinutes;

const weekdayFormat = new Intl.DateTimeFormat("en-PH", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
	weekday: "long",
});

export const dayLabel = (date: string) => {
	const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);

	return weekdayFormat.format(new Date(Date.UTC(year, month - 1, day)));
};

export const weekHref = (weekStart: string) => `/student/war/${weekStart}`;

export const printHref = (weekStart: string) =>
	`/student/war/${weekStart}/print`;

export const timeHref = (weekStart: string, date: string) =>
	`/student/time-records?week=${encodeURIComponent(weekStart)}&date=${encodeURIComponent(date)}`;

export const fileSizeLabel = (bytes: number) => {
	if (bytes < 1024) {
		return `${bytes} B`;
	}

	if (bytes < 1024 * 1024) {
		return `${(bytes / 1024).toFixed(1)} KB`;
	}

	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const statusOrder = [
	"approved",
	"submitted",
	"needs_revision",
	"rejected",
	"draft",
] as const;

export const timeRecordSummary = (
	statusCounts: Readonly<Record<string, number>>,
	totalMinutes: number,
	hasTimeRecords: boolean
) => {
	if (!hasTimeRecords) {
		return "No time records";
	}

	const parts = statusOrder
		.filter((status) => (statusCounts[status] ?? 0) > 0)
		.map(
			(status) =>
				`${statusCounts[status]} ${timeStatusLabel(status).toLowerCase()}`
		);

	return `${minuteLabel(totalMinutes)} · ${parts.join(", ")}`;
};

export const weekActionLabel = (input: {
	hasTimeRecords: boolean;
	reportStatus: string | null;
}) => {
	if (input.reportStatus === "draft") {
		return "Resume draft";
	}

	if (input.reportStatus === "needs_revision" || input.reportStatus === "rejected") {
		return "Revise report";
	}

	if (input.reportStatus === "submitted" || input.reportStatus === "approved") {
		return "View report";
	}

	return input.hasTimeRecords ? "Start report" : "Open week";
};
