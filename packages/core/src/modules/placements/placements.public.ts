import type { AnnouncementRepository } from "./application/ports/announcement-repository";
import type { OjtTemplateRepository } from "./application/ports/ojt-template-repository";
import type { PlacementReadsRepository } from "./application/ports/placement-reads-repository";
import type { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";

export type AnnouncementRepositoryContract =
  typeof AnnouncementRepository.Service;

export type OjtTemplateRepositoryContract =
  typeof OjtTemplateRepository.Service;

export type PlacementReadsRepositoryContract =
  typeof PlacementReadsRepository.Service;

export type PlacementWorkflowRepositoryContract =
  typeof PlacementWorkflowRepository.Service;

export {
  decideClearance,
  listClearances,
  requestClearance,
} from "./application/clearance";

export {
  deleteFolderDraft,
  readFolderDraft,
  saveFolderDraft,
} from "./application/folder-draft";

export type {
  FolderDraftHeldReason,
  FolderDraftRead,
} from "./application/folder-draft";

export {
  deleteJournalEntry,
  listJournal,
  saveJournalEntry,
} from "./application/journal";

export {
  deleteJournalNote,
  readJournalWorkspace,
  saveJournalNote,
} from "./application/journal-entries";

export type {
  JournalWorkspaceBlocked,
  JournalWorkspaceReady,
  JournalWorkspaceView,
} from "./application/journal-entries";

export { JournalRepository } from "./application/ports/journal-repository";

export type {
  JournalDeleteResult,
  JournalEntryRow,
  JournalPlacementView,
  JournalSaveResult,
  JournalWorkspaceRead,
} from "./application/ports/journal-repository";

export {
  JournalValidationError,
  journalEntryProblems,
  journalMatchesSearch,
  journalPreview,
} from "./domain/journal-entry";

export type { JournalFieldProblem } from "./domain/journal-entry";

export {
  journalDeleteSchema,
  journalNoteSchema,
  journalSearchSchema,
} from "./journal-contract";

export type {
  JournalDeletePayload,
  JournalNotePayload,
  JournalSearchPayload,
} from "./journal-contract";

export {
  readTimeWorkspace,
  saveTimeRecord,
  submitTimeRecord,
  voidTimeRecord,
} from "./application/time-entries";

export type {
  TimeDayView,
  TimeSaveUseCaseInput,
  TimeWorkspaceBlocked,
  TimeWorkspaceReady,
  TimeWorkspaceView,
} from "./application/time-entries";

export { TimeRecordRepository } from "./application/ports/time-record-repository";

export type {
  SavedTimeRecordView,
  TimeActionRecord,
  TimeContextRead,
  TimePlacementView,
  TimePrefillView,
  TimeRecordRowView,
  TimeSaveInput,
  TimeSaveResult,
} from "./application/ports/time-record-repository";

export {
  computeTimeDays,
  defaultDailyLimitMinutes,
  editableTimeRecordStatuses,
  explanationMaxLength,
  formatClockTime,
  isEditableTimeRecordStatus,
  maxTimeIntervals,
  minutesOfUtcDate,
  parseClockToMinutes,
  parseDailyLimitValue,
  parseScheduleTimeRange,
  parseScheduleWeekdays,
  timeRecordLockedMessage,
  timeRecordStatuses,
  TimeRecordValidationError,
  validateTimeEntry,
} from "./domain/time-record";

export type {
  DayComputation,
  ParsedInterval,
  TimeField,
  TimeFieldProblem,
  TimeIntervalInput,
  TimeRecordStatus,
  TimeValidationInput,
  TimeValidationResult,
} from "./domain/time-record";

export {
  addDaysToDateOnly,
  dateOnlyToUtc,
  endOfWeekDateOnly,
  isValidDateOnly,
  manilaDateOnly,
  manilaDateTimeParts,
  startOfWeekDateOnly,
  utcToDateOnly,
  weekdayOfDateOnly,
} from "./domain/time-calendar";

export {
  timeEntrySchema,
  timeIntervalSchema,
  timeRecordActionSchema,
} from "./time-contract";

export type {
  TimeEntryPayload,
  TimeRecordActionPayload,
} from "./time-contract";

export {
  decideNarrativeReport,
  listNarrativeQueue,
  openPefForm,
  readPlacementProgress,
  submitNarrativeReport,
} from "./application/narrative";

export {
  decideWar,
  deleteWarDraft,
  listWarQueue,
  listWarReports,
  saveWarDraft,
  submitSignedWar,
  warWeekEnd,
} from "./application/war";

export { reassignPlacementAdviser } from "./application/reassign-placement";

export {
  listAdviserAnnouncements,
  listSectionAnnouncements,
  postAnnouncement,
  removeAnnouncement,
  updateAnnouncement,
} from "./application/announcements";

export { AnnouncementRepository } from "./application/ports/announcement-repository";

export type {
  AnnouncementFields,
  AnnouncementRow,
  AnnouncementStatus,
} from "./domain/announcement";

export type { AnnouncementUpdateField } from "./domain/announcement";

export {
  announcementBodyMaxLength,
  announcementEndsAtProblem,
  announcementUpdateFields,
  announcementBodyMinLength,
  announcementIsVisible,
  announcementProblems,
  announcementReasonMaxLength,
  announcementReasonMinLength,
  announcementReasonProblem,
  announcementStatuses,
  announcementTitleMaxLength,
  announcementTitleMinLength,
} from "./domain/announcement";

export {
  listAdviserPlacements,
  listNarrativeHistory,
  listWarSubmissions,
  listWarWeeks,
  readAdviserPlacement,
  readAdviserQueue,
  readSectionContexts,
  readStudentPlacement,
  readWarWeek,
} from "./application/placement-reads";

export {
  listOjtTemplates,
  openOjtTemplate,
  publishOjtTemplate,
} from "./application/ojt-templates";

export { OjtTemplateRepository } from "./application/ports/ojt-template-repository";

export type {
  OjtTemplateFile,
  OjtTemplateRow,
  PublishTemplateInput,
} from "./application/ports/ojt-template-repository";

export { PlacementReadsRepository } from "./application/ports/placement-reads-repository";

export type {
  AdviserQueueRead,
  AdviserScopedRead,
} from "./application/ports/placement-reads-repository";

export type {
  AdviserPlacementRow,
  AdviserQueue,
  AdviserQueueCounts,
  FileRef,
  NarrativeHistoryRow,
  NarrativeQueueRow,
  NarrativeStatusView,
  PlacementHours,
  PlacementOverview,
  PlacementRoute,
  PlacementStatusView,
  SectionCourseContext,
  StudentPlacementView,
  WarDayView,
  WarDraftSummary,
  WarStatusView,
  WarSubmissionHistoryRow,
  WarSubmissionView,
  WarTimeRangeView,
  WarWeekView,
} from "./domain/placement-views";

export {
  mayReadDraftText,
  narrativeStatusOf,
  redactDraftText,
  redactWarWeeks,
  warWeekStatus,
} from "./domain/placement-views";

export type { OjtTemplateKind } from "./domain/ojt-template";

export {
  isOjtTemplateKind,
  nextTemplateVersion,
  ojtTemplateKinds,
  ojtTemplateLabels,
  requiresHoursTarget,
  templateInstructionsMaxLength,
  templateInstructionsMinLength,
  templateInstructionsProblem,
} from "./domain/ojt-template";

export {
  ojtTemplateKindSchema,
  openTemplateSchema,
  postAnnouncementSchema,
  reassignPlacementAdviserSchema,
  removeAnnouncementSchema,
  updateAnnouncementSchema,
  placementIdQuerySchema,
  publishTemplateSchema,
  reportIdQuerySchema,
  warSubmissionsQuerySchema,
} from "./placement-reads.contract";

export type {
  OpenTemplatePayload,
  PostAnnouncementPayload,
  PublishTemplatePayload,
  ReassignPlacementAdviserPayload,
  RemoveAnnouncementPayload,
  UpdateAnnouncementPayload,
} from "./placement-reads.contract";

export { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";

export type {
  ClearanceDetail,
  ClearanceEvidenceInput,
  ClearanceRow,
  FolderDraftFileRow,
  FolderDraftFiles,
  FolderDraftRoute,
  FolderDraftRow,
  JournalRow,
  NarrativeRow,
  OutsideHostInput,
  PlacementProgress,
  WarDayRow,
  WarQueueRow,
  WarReportRow,
  WarSubmissionRow,
} from "./application/ports/placement-workflow-repository";

export { folderDraftRoutes } from "./application/ports/placement-workflow-repository";

export type {
  ClearanceDecision,
  ClearanceEvidenceKind,
  ClearanceStatus,
  ClearanceSubmissionDecision,
  GateResult,
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "./domain/lcc-workflow";

export {
  clearanceDecisionIsComplete,
  clearanceEvidenceKinds,
  clearanceEvidenceLabels,
  clearanceStatuses,
  clearanceSubmissionDecisions,
  contentHashPattern,
  endOfWeek,
  hoursGate,
  journalBodyMaxLength,
  journalProblems,
  minutesLabel,
  narrativeStatuses,
  startOfWeek,
  warDayMaxMinutes,
  warDayProblems,
  warSubmissionStatuses,
  warWeekMaxMinutes,
  weekMinutes,
  weekNumberFor,
} from "./domain/lcc-workflow";

export {
  clearanceDecisionSchema,
  clearanceEvidenceKindSchema,
  clearanceEvidenceSchema,
  clearanceStatusSchema,
  decideClearanceSchema,
  decideNarrativeSchema,
  decideWarSchema,
  journalEntrySchema,
  narrativeDecisionSchema,
  placementProgressSchema,
  requestClearanceSchema,
  submitNarrativeSchema,
  submitSignedWarSchema,
  warDaySchema,
  warDecisionSchema,
  warDraftSchema,
} from "./placement-workflow.contract";

export type {
  DecideClearancePayload,
  DecideNarrativePayload,
  DecideWarPayload,
  JournalEntryPayload,
  RequestClearancePayload,
  SubmitNarrativePayload,
  SubmitSignedWarPayload,
  WarDraftPayload,
} from "./placement-workflow.contract";

export { endPlacement } from "./application/end-placement";

export { getPlacement } from "./application/get-placement";

export { listAdvisers } from "./application/list-advisers";

export { listPlacements } from "./application/list-placements";

export type {
  AdviserOption,
  EvaluationSummary,
  PlacementDetail,
  PlacementRow,
  PlacementTimeTotals,
} from "./application/ports/placements-repository";

export { canEndPlacement } from "./domain/placement-policy";

export type {
  EvaluationFacts,
  PlacementStatus,
} from "./domain/placement-policy";

export {
  endPlacementSchema,
  placementListQuerySchema,
  placementStatusSchema,
} from "./placements.contract";

export type {
  EndPlacementInput,
  PlacementListQuery,
} from "./placements.contract";

export {
	readStudentWarOverview,
	readStudentWarWeek,
	saveStudentWarDraft,
	submitStudentWarReport,
	WarValidationError,
} from "./application/war-reports";

export type {
	StudentWarDay,
	StudentWarHistoryEntry,
	StudentWarOverviewBlocked,
	StudentWarOverviewEmpty,
	StudentWarOverviewReady,
	StudentWarOverviewReport,
	StudentWarOverviewView,
	StudentWarOverviewWeek,
	StudentWarSaveResult,
	StudentWarSubmitResult,
	StudentWarWeekBlocked,
	StudentWarWeekReady,
	StudentWarWeekView,
} from "./application/war-reports";

export { WarRepository } from "./application/ports/war-repository";

export type {
	WarFileRef,
	WarHistoryEntry,
	WarJournalEntry,
	WarPlacementContext,
	WarReportRecord,
	WarRepositoryContract,
	WarSaveDraftInput,
	WarSaveDraftResult,
	WarSubmitInput,
	WarSubmitResult,
	WarTimeRecordRow,
} from "./application/ports/war-repository";

export {
	warDraftFormSchema,
	warSubmitFormSchema,
} from "./war-contract";

export type {
	WarDraftFormPayload,
	WarSubmitFormPayload,
} from "./war-contract";

export {
	decodeWarSummary,
	encodeWarSummary,
	normalizeWarWeek,
	warAccomplishmentMaxLength,
	warAccomplishmentMinLength,
	warAuthorizedWeekStarts,
	warContentHash,
	warReportStatuses,
	warStatusEditable,
	warWeekDays,
	warWeekNumber,
} from "./domain/war-report";
