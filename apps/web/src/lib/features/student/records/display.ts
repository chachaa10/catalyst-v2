import type { StatusTone } from "#lib/components/app/types.ts";

import type {
	OjtCompletionState,
	OjtPlacementStatusKey,
	OjtTimeRecordStatusKey,
	OjtWeeklyReportStatusKey,
} from "./types.ts";

export const ojtPlacementTone = (key: OjtPlacementStatusKey): StatusTone => {
	if (key === "active") {
		return "active";
	}

	if (key === "completed") {
		return "success";
	}

	if (key === "pending_requirements" || key === "inactive") {
		return "warning";
	}

	if (key === "pending_deployment") {
		return "attention";
	}

	if (key === "pending_completion_review") {
		return "active";
	}

	return "neutral";
};

export const ojtTimeRecordTone = (
	key: OjtTimeRecordStatusKey
): StatusTone => {
	if (key === "approved") {
		return "success";
	}

	if (key === "submitted") {
		return "attention";
	}

	if (key === "needs_revision") {
		return "warning";
	}

	if (key === "rejected") {
		return "danger";
	}

	return "neutral";
};

export const ojtWeeklyReportTone = (
	key: OjtWeeklyReportStatusKey
): StatusTone => {
	if (key === "approved") {
		return "success";
	}

	if (key === "submitted") {
		return "attention";
	}

	if (key === "needs_revision") {
		return "warning";
	}

	if (key === "rejected") {
		return "danger";
	}

	return "neutral";
};

export const ojtCompletionTone = (
	state: OjtCompletionState,
	statusKey: OjtPlacementStatusKey
): StatusTone => {
	if (state === "completed") {
		return "success";
	}

	if (state === "target_reached") {
		return statusKey === "pending_completion_review" ? "attention" : "active";
	}

	if (state === "below_target" || state === "no_target") {
		return "warning";
	}

	return "neutral";
};

export const ojtRequestStatusTone = (label: string): StatusTone => {
	const normalized = label.trim().toLowerCase();

	if (normalized === "approved") {
		return "success";
	}

	if (normalized === "rejected") {
		return "danger";
	}

	if (normalized === "pending" || normalized === "under review") {
		return "attention";
	}

	return "neutral";
};

export const ojtEvidenceTone = (statusKey: string): StatusTone => {
	if (statusKey === "approved") {
		return "success";
	}

	if (statusKey === "rejected") {
		return "danger";
	}

	if (statusKey === "needs_revision") {
		return "warning";
	}

	if (statusKey === "submitted") {
		return "active";
	}

	if (statusKey === "under_review" || statusKey === "draft") {
		return "attention";
	}

	return "neutral";
};

export const formatFileSize = (bytes: number) => {
	if (!Number.isFinite(bytes) || bytes <= 0) {
		return "0 KB";
	}

	if (bytes < 1024 * 1024) {
		return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	}

	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const manilaTime = new Intl.DateTimeFormat("en-PH", {
	hour: "numeric",
	minute: "2-digit",
	timeZone: "Asia/Manila",
});

export const formatManilaTime = (value: string | null | undefined) => {
	if (value === null || value === undefined || value.length === 0) {
		return "Not set";
	}

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return "Not set";
	}

	return manilaTime.format(date);
};
