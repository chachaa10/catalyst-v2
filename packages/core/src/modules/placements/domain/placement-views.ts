import type { Role } from "@core/shared/roles";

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

export interface FileRef {
  documentId: string;
  fileName: string;
  sizeBytes: number;
}

export interface PlacementHours {
  recordedMinutes: number;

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

export interface WarDraftSummary {
  dayCount: number;
  updatedAt: string;
  weeklyMinutes: number;
}

export interface WarSubmissionView {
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
  canEditDraft: boolean;
  decidedAt: string | null;

  draft: WarDraftSummary | null;

  draftDays: WarDayView[] | null;

  id: string;
  placementId: string;
  returnReason: string | null;

  revision: number;
  signedFile: FileRef | null;
  status: WarStatusView;
  studentName: string;
  submittedAt: string | null;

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

export const mayReadDraftText = (role: Role) => role === "student";

export const redactDraftText = (week: WarWeekView, role: Role) =>
  mayReadDraftText(role)
    ? week
    : ({ ...week, draftDays: null } satisfies WarWeekView);

export const redactWarWeeks = (weeks: readonly WarWeekView[], role: Role) =>
  weeks.map((week) => redactDraftText(week, role));

export const warWeekStatus: (input: {
  draftExists: boolean;
  latestStatus: "in_review" | "recorded" | "returned" | null;
}) => WarStatusView = (input) => {
  if (input.latestStatus) {
    return input.latestStatus;
  }

  return input.draftExists ? "draft" : "none";
};

export const narrativeStatusOf = (
  latest: "in_review" | "returned" | "accepted" | null
) => latest ?? "none";
