import type {
	StudentWarDay,
	StudentWarHistoryEntry,
	StudentWarOverviewReady,
	StudentWarOverviewView,
	StudentWarWeekReady,
	StudentWarWeekView,
	WarJournalEntry,
	WarReportRecord,
} from "@catalyst-v2/core/ojt-records";

export type {
	StudentWarDay,
	StudentWarHistoryEntry,
	StudentWarOverviewReady,
	StudentWarOverviewView,
	StudentWarWeekReady,
	StudentWarWeekView,
	WarJournalEntry,
	WarReportRecord,
};

export type WarIndexRead =
	| { readonly kind: "error"; readonly message: string }
	| StudentWarOverviewView;

export type WarDetailRead =
	| { readonly kind: "error"; readonly message: string }
	| StudentWarWeekView;

export interface WarSavedFeedback {
	readonly changedDates: readonly string[];
	readonly changes: readonly string[];
	readonly created: boolean;
	readonly filledDayCount: number;
	readonly status: string;
	readonly text: string;
	readonly title: string;
	readonly updatedAt: string;
	readonly weekEnd: string;
	readonly weekStart: string;
	readonly workedDayCount: number;
}

export interface WarSubmittedFeedback {
	readonly adviserName: string | null;
	readonly changes: readonly string[];
	readonly contentHash: string;
	readonly documentId: string;
	readonly fileName: string;
	readonly previousFileName: string | null;
	readonly revision: number;
	readonly sizeBytes: number;
	readonly status: "submitted";
	readonly submittedAt: string | null;
	readonly text: string;
	readonly title: string;
	readonly weekEnd: string;
	readonly weekStart: string;
}

export interface WarActionData {
	error?: string;
	fieldErrors?: Record<string, string>;
	intent?: string;
	saved?: WarSavedFeedback;
	submitted?: WarSubmittedFeedback;
}
