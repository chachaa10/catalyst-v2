import type { Role } from "../../../shared/roles";

/**
 * The read models for the Student and OJT Adviser portals.
 * Each value answers one screen question. The record scope decides which rows
 * the adapter returns, and the use case redacts the private parts.
 */
export type PlacementRoute = "outside" | "portal";

export type PlacementStatusView = "active" | "completed" | "ended";

export type NarrativeStatusView =
  | "none"
  | "in_review"
  | "returned"
  | "accepted";

export type WarStatusView =
  | "none"
  | "draft"
  | "in_review"
  | "recorded"
  | "returned";

/** A private file. The screen builds the href from the document id. */
export interface FileRef {
  documentId: string;
  fileName: string;
  sizeBytes: number;
}

export interface PlacementHours {
  /** The minutes from the recorded signed WARs. */
  recordedMinutes: number;
  /** The program target. `null` means the school did not confirm it. */
  targetMinutes: number | null;
}

export interface StudentPlacementView {
  adviserName: string;
  companyName: string;
  hours: PlacementHours;
  id: string;
  narrativeStatus: NarrativeStatusView;
  ojtComplete: boolean;
  pefBlockedReason: string | null;
  pefOpen: boolean;
  programCode: string;
  route: PlacementRoute;
  sectionCourseCode: string;
  startedAt: string;
  status: PlacementStatusView;
  supervisorName: string | null;
}

/**
 * One placement after a change, such as a reviewer handover.
 * It holds the adviser of record, the hours, and the state.
 */
export interface PlacementOverview {
  adviserId: string;
  adviserName: string;
  companyName: string;
  hours: PlacementHours;
  id: string;
  programCode: string;
  sectionCourseCode: string;
  startedAt: string;
  status: PlacementStatusView;
  studentName: string;
}

/** One signed revision of a WAR week. It holds no draft text. */
export interface WarSubmissionHistoryRow {
  contentSha256: string;
  decidedAt: string | null;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: FileRef | null;
  status: "in_review" | "recorded" | "returned";
  submittedAt: string;
}

/** The section course that the account works inside. No file and no person. */
export interface SectionCourseContext {
  adviserName: string | null;
  code: string;
  id: string;
  ojtTargetMinutes: number | null;
  programCode: string;
  programName: string;
  studentCount: number;
  termCode: string;
}

export interface WarTimeRangeView {
  endMinute: number;
  startMinute: number;
}

export interface WarDayView {
  accomplishments: string;
  netMinutes: number;
  timeRanges: WarTimeRangeView[];
  workDate: string;
}

/** What a WAR draft holds. The adviser receives the summary and never the text. */
export interface WarDraftSummary {
  dayCount: number;
  updatedAt: string;
  weeklyMinutes: number;
}

export interface WarSubmissionView {
  /** The hash of the signed file. It proves the same content once. */
  contentSha256: string;
  decidedAt: string | null;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: FileRef | null;
  status: "in_review" | "recorded" | "returned";
  submittedAt: string;
}

export interface WarWeekView {
  /** The draft is editable while no signed copy waits for review. */
  canEditDraft: boolean;
  decidedAt: string | null;
  /** The draft summary. The adviser reads this and no more. */
  draft: WarDraftSummary | null;
  /** The draft text. Only the owning student reads this. */
  draftDays: WarDayView[] | null;
  /** The report id. The WAR draft and its signed revisions hang on it. */
  id: string;
  placementId: string;
  returnReason: string | null;
  /** The latest signed revision. Zero means the week holds a draft only. */
  revision: number;
  signedFile: FileRef | null;
  status: WarStatusView;
  studentName: string;
  submittedAt: string | null;
  /** The recorded minutes, or the draft total when nothing is recorded. */
  totalMinutes: number | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}

export interface NarrativeHistoryRow {
  decidedAt: string | null;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: FileRef;
  status: NarrativeStatusView;
  submittedAt: string;
  targetMinutes: number | null;
}

export interface NarrativeQueueRow extends NarrativeHistoryRow {
  companyName: string;
  placementId: string;
  studentName: string;
}

export interface AdviserPlacementRow {
  companyName: string;
  hours: PlacementHours;
  id: string;
  narrativeStatus: NarrativeStatusView;
  programCode: string;
  sectionCourseCode: string;
  startedAt: string;
  status: PlacementStatusView;
  studentName: string;
  warInReview: number;
}

export interface AdviserQueueCounts {
  narratives: number;
  war: number;
}

export interface AdviserQueue {
  counts: AdviserQueueCounts;
  narratives: NarrativeQueueRow[];
  war: WarWeekView[];
}

/** The owning student reads the draft text. No other role does. */
export const mayReadDraftText = (role: Role): boolean => role === "student";

/**
 * Remove the draft text from a week for each role that does not own it.
 * The adviser keeps the summary, so the queue still shows the week work.
 */
export const redactDraftText = (week: WarWeekView, role: Role): WarWeekView =>
  mayReadDraftText(role) ? week : { ...week, draftDays: null };

export const redactWarWeeks = (
  weeks: readonly WarWeekView[],
  role: Role
): WarWeekView[] => weeks.map((week) => redactDraftText(week, role));

/** The week state from the latest signed revision and the draft. */
export const warWeekStatus = (input: {
  draftExists: boolean;
  latestStatus: "in_review" | "recorded" | "returned" | null;
}): WarStatusView => {
  if (input.latestStatus) {
    return input.latestStatus;
  }
  return input.draftExists ? "draft" : "none";
};

/** The narrative state of one placement from its latest submission. */
export const narrativeStatusOf = (
  latest: "in_review" | "returned" | "accepted" | null
): NarrativeStatusView => latest ?? "none";
