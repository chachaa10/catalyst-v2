import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  WarDayStatusMap,
  WarReportStatus,
  WarTimeRecordFact,
} from "@core/modules/ojt-records/domain/war-report";
import { Context } from "effect";
import type { Effect } from "effect";

import type { RecordedAuditEvents } from "./recorded-events";

export interface WarPlacementContext {
  readonly adviserName: string | null;
  readonly companyName: string;
  readonly confirmedAt: string;
  readonly endedOn: string | null;
  readonly id: string;
  readonly institutionName: string;
  readonly officialCompletionDate: string | null;
  readonly officialStartDate: string | null;
  readonly positionTitle: string;
  readonly programCode: string;
  readonly programName: string;
  readonly schedule: string | null;
  readonly sectionName: string;
  readonly status: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentNumber: string;
  readonly supervisorName: string | null;
}

export interface WarFileRef {
  readonly checksumSha256: string | null;
  readonly documentId: string;
  readonly fileName: string;
  readonly sizeBytes: number;
}

export interface WarReportRecord {
  readonly createdAt: string;
  readonly dayStatuses: WarDayStatusMap | null;
  readonly id: string;
  readonly reviewFeedback: string | null;
  readonly reviewedAt: string | null;
  readonly reviewedByName: string | null;
  readonly slug: string;
  readonly status: WarReportStatus;
  readonly submittedAt: string | null;
  readonly summary: string;
  readonly supportingFile: WarFileRef | null;
  readonly updatedAt: string;
  readonly weekEnd: string;
  readonly weekStart: string;
}

export interface WarJournalEntry {
  readonly body: string;
  readonly entryDate: string;
  readonly id: string;
  readonly updatedAt: string;
}

export interface WarHistoryEntry {
  readonly action: string;
  readonly actorName: string | null;
  readonly actorRole: string | null;
  readonly changedDays: readonly string[];
  readonly contentSha256: string | null;
  readonly createdAt: string;
  readonly documentId: string | null;
  readonly fileName: string | null;
  readonly id: string;
  readonly outcome: string;
  readonly reason: string | null;
  readonly recordedMinutes: number | null;
  readonly revision: number | null;
}

export type WarTimeRecordRow = WarTimeRecordFact;

export interface WarSaveDraftInput {
  readonly actorId: string;
  readonly changedDates: readonly string[];
  readonly dayStatuses?: string | null;
  readonly placementId: string;
  readonly summary: string;
  readonly weekEnd: string;
  readonly weekStart: string;
}

export interface WarSaveDraftResult extends RecordedAuditEvents {
  readonly created: boolean;
  readonly report: WarReportRecord;
}

export interface WarStructuredSnapshotDay {
  readonly breakMinutes: number;
  readonly date: string;
  readonly netMinutes: number;
  readonly records: readonly {
    readonly breakMinutes: number;
    readonly renderedMinutes: number;
    readonly slug: string;
    readonly status: string;
    readonly timeIn: string;
    readonly timeOut: string;
  }[];
  readonly statuses: readonly string[];
  readonly timeIn: string | null;
  readonly timeOut: string | null;
  readonly worked: boolean;
}

export interface WarStructuredSnapshot {
  readonly accomplishments: Readonly<Record<string, string>>;
  readonly contentHash: string;
  readonly dayStatuses: WarDayStatusMap;
  readonly days: readonly WarStructuredSnapshotDay[];
  readonly placementId: string;
  readonly studentId: string;
  readonly weekEnd: string;
  readonly weekStart: string;
}

export interface WarSubmitInput {
  readonly actorId: string;
  readonly checksumSha256: string;
  readonly contentHash: string;
  readonly dayStatuses?: WarDayStatusMap | null;
  readonly fileName: string;
  readonly mimeType: string;
  readonly placementId: string;
  readonly sizeBytes: number;
  readonly storageKey: string;
  readonly structuredSnapshot?: WarStructuredSnapshot | null;
  readonly summary: string;
  readonly weekEnd: string;
  readonly weekStart: string;
}

export interface WarSubmitResult extends RecordedAuditEvents {
  readonly created: boolean;
  readonly file: WarFileRef;
  readonly previousFile: WarFileRef | null;
  readonly report: WarReportRecord;
  readonly revision: number;
  readonly unchangedContent: boolean;
}

export interface WarRepositoryContract {
  readonly listJournalEntries: (input: {
    placementId: string;
    weekEnd: string;
    weekStart: string;
  }) => Effect.Effect<WarJournalEntry[], OjtRecordsError>;
  readonly listReportHistory: (input: {
    reportSlug: string;
  }) => Effect.Effect<WarHistoryEntry[], OjtRecordsError>;
  readonly listReports: (input: {
    placementId: string;
  }) => Effect.Effect<WarReportRecord[], OjtRecordsError>;
  readonly listTimeRecords: (input: {
    placementId: string;
    weekEnd?: string | null;
    weekStart?: string | null;
  }) => Effect.Effect<WarTimeRecordRow[], OjtRecordsError>;
  readonly readPlacementContext: (input: {
    actorId: string;
  }) => Effect.Effect<WarPlacementContext | null, OjtRecordsError>;
  readonly readReport: (input: {
    placementId: string;
    weekStart: string;
  }) => Effect.Effect<WarReportRecord | null, OjtRecordsError>;
  readonly saveDraft: (
    input: WarSaveDraftInput
  ) => Effect.Effect<WarSaveDraftResult, OjtRecordsError>;
  readonly submitReport: (
    input: WarSubmitInput
  ) => Effect.Effect<WarSubmitResult, OjtRecordsError>;
}

export class WarRepository extends Context.Service<
  WarRepository,
  WarRepositoryContract
>()("catalyst-v2/ojt-records/WarRepository") {}
