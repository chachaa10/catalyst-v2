export { reviewCompletion, readCompletion } from "./application/work-records";

export {
  OjtRecordsConflictError,
  OjtRecordsDatabaseError,
  OjtRecordsForbiddenError,
  OjtRecordsNotFoundError,
  OjtRecordsValidationError,
  isOjtRecordsError,
  ojtRecordsConflictError,
  ojtRecordsDatabaseError,
  ojtRecordsErrorFromIdentity,
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "./application/ojt-records-errors";

export type {
  OjtRecordsConflictReason,
  OjtRecordsDatabaseReason,
  OjtRecordsError,
  OjtRecordsForbiddenReason,
  OjtRecordsNotFoundReason,
  OjtRecordsValidationIssue,
  OjtRecordsValidationReason,
} from "./application/ojt-records-errors";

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

export { journalMatchesSearch, journalPreview } from "./domain/journal-entry";

export {
  journalDeleteSchema,
  journalEntrySchema,
  journalNoteSchema,
  journalSearchSchema,
} from "./journal.contract";

export type {
  JournalDeletePayload,
  JournalEntryPayload,
  JournalNotePayload,
  JournalSearchPayload,
} from "./journal.contract";

export {
  listPlacementTimeRecords,
  readTimeWorkspace,
  reviewTimeRecord,
  saveTimeRecord,
  submitTimeRecord,
  voidTimeRecord,
} from "./application/time-entries";

export type {
  ReviewTimeRecordInput,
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
  parseScheduleTimeRange,
  parseScheduleWeekdays,
  timeRecordLockedMessage,
  timeRecordStatuses,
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
} from "./time.contract";

export type {
  TimeEntryPayload,
  TimeRecordActionPayload,
} from "./time.contract";

export {
  decideNarrativeReport,
  readNarrativeReview,
  reviewNarrative,
  openNarrativeVersion,
  listNarrativeQueue,
  openPefForm,
  readPlacementProgress,
  readNarrativeWorkspace,
  authorizeNarrativeDraft,
  saveNarrativeDraft,
  narrativeLimitMb,
  submitNarrativeReport,
} from "./application/narrative";

export {
  decideWar,
  decideWarBatch,
  deleteWarDraft,
  reopenWar,
  listWarQueue,
  listWarReports,
  saveWarDraft,
  submitSignedWar,
  warWeekEnd,
} from "./application/war";

export { RecordsWorkflowRepository } from "./application/ports/records-workflow-repository";

export type {
  JournalRow,
  NarrativeRow,
  PlacementProgress,
  RecordsWorkflowRepositoryContract,
  WarDayRow,
  WarQueueRow,
  WarReportRow,
  WarSubmissionRow,
} from "./application/ports/records-workflow-repository";

export {
  contentHashPattern,
  endOfWeek,
  hoursGate,
  minutesLabel,
  narrativeStatuses,
  startOfWeek,
  warDayMaxMinutes,
  warDayProblems,
  warSubmissionStatuses,
  warWeekMaxMinutes,
  weekMinutes,
  weekNumberFor,
} from "./domain/records-workflow";

export type {
  GateResult,
  HoursProgress,
  NarrativeDecision,
  NarrativeStatus,
  WarDayInput,
  WarDecision,
  WarSubmissionStatus,
} from "./domain/records-workflow";

export { journalBodyMaxLength } from "./domain/journal-entry";

export {
  decideNarrativeSchema,
  narrativeDecisionSchema,
  placementProgressSchema,
  submitNarrativeSchema,
} from "./narrative.contract";

export type {
  DecideNarrativePayload,
  SubmitNarrativePayload,
} from "./narrative.contract";

export {
  decideWarSchema,
  submitSignedWarSchema,
  warDaySchema,
  warDecisionSchema,
  warDraftSchema,
} from "./war.contract";

export type {
  DecideWarPayload,
  SubmitSignedWarPayload,
  WarDraftPayload,
} from "./war.contract";

export {
  readStudentOjtRecordDetail,
  readStudentOjtRecords,
} from "./application/ojt-records";

export type {
  OjtCarryOverView,
  OjtCompletionState,
  OjtCompletionSummary,
  OjtCorrectionView,
  OjtDailyRecordView,
  OjtHoursSummary,
  OjtLinkedPlacementView,
  OjtPlacementChangeView,
  OjtPlacementRecordRowView,
  OjtPlacementStatusKey,
  OjtRecordsDetailView,
  OjtRecordsListView,
  OjtTimeRecordStatusKey,
  OjtWeekView,
  OjtWeeklyReportStatusKey,
} from "./domain/ojt-records-view";

export {
  deriveOjtRecordsDetailView,
  deriveOjtRecordsListView,
  ojtMinutesText,
  ojtPlacementStatusKeys,
  ojtPlacementStatusLabels,
  ojtTimeRecordStatusLabels,
  ojtWeeklyReportStatusLabels,
} from "./domain/ojt-records-view";

export {
  readStudentWarOverview,
  readStudentWarWeek,
  saveStudentWarDraft,
  submitStudentWarReport,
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
  warDayStatusSchema,
  warDraftFormSchema,
  warSubmitFormSchema,
} from "./war.contract";

export type { WarDraftFormPayload, WarSubmitFormPayload } from "./war.contract";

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

export {
  confirmMoaCoverage,
  recordCertificateReceipt,
  createPlacementHold,
  decideOvertimeAuthorization,
  listMoaCoverages,
  listMoaProposals,
  listOvertimeAuthorizations,
  listPlacementHolds,
  listSharedMoaCoverages,
  readAdviserWorkSummaries,
  readPlacementWorkSummary,
  readRepresentativeInternSummaries,
  readStudentLedger,
  readWorkCreditSummary,
  reconcilePlacementCreditRelease,
  releasePlacementHold,
  reviewMoaProposal,
  savePlacementLedger,
  saveStudentLedger,
  submitMoaProposal,
  submitOvertimeAuthorization,
} from "./application/work-records";

export type {
  PlacementCreditSummary,
  WorkCreditSummaryView,
} from "./application/work-records";

export { WorkRecordsRepository } from "./application/ports/work-records-repository";

export type {
  CreateHoldInput,
  CreateHoldResult,
  CreateMoaCoverageInput,
  CreateMoaProposalInput,
  CreateOvertimeAuthorizationInput,
  CreateOvertimeAuthorizationResult,
  DecideOvertimeAuthorizationInput,
  LedgerDepartmentPeriod,
  LedgerPlacementFacts,
  MoaCoverageListRow,
  MoaCoverageRow,
  MoaCoverageStatusRow,
  MoaProposalListRow,
  MoaProposalRow,
  MoaProposalStatusRow,
  OvertimeAuthorizationRow,
  PlacementCreditFactRow,
  PlacementHoldRow,
  ReleaseHoldInput,
  ReviewMoaProposalInput,
  SaveLedgerInput,
  SharedMoaCoverageRow,
  StoredPlacementLedger,
  WorkRecordsRepositoryContract,
} from "./application/ports/work-records-repository";

export {
  computePlacementCredit,
  modeAllowsDigital,
  modeAllowsPhysical,
  modeRequiresDigital,
  modeRequiresPhysical,
  moaCoverageValidOn,
  moaCoveredAtPlacementStart,
  moaRecordingAllowedOn,
  placementHeldOn,
  moaProposalKindSchema,
  recordingBlockedMessage,
  recordingBlockedReason,
  requirementSubmissionModeLabels,
  requirementSubmissionModeOf,
  requirementSubmissionModes,
  submissionRequirementSatisfied,
} from "./domain/work-eligibility";

export type {
  MoaCoverageFact,
  MoaCoverageScope,
  OvertimeAuthorizationFact,
  PlacementCreditTimeFact,
  PlacementCreditFacts,
  PlacementHoldFact,
  RecordingBlockedReason,
  RequirementSubmissionMode,
} from "./domain/work-eligibility";

export {
  decodeWarDayStatuses,
  encodeWarDayStatuses,
  isWarDayStatusKey,
  warDayStatusKeys,
  warQualifiesAsRest,
  warRestProblem,
} from "./domain/war-report";

export type { WarDayStatusKey, WarDayStatusMap } from "./domain/war-report";

export {
  configureRequirementModeFormSchema,
  confirmMoaCoverageFormSchema,
  createPlacementHoldFormSchema,
  decideOvertimeFormSchema,
  decideWarBatchFormSchema,
  moaProposalRejectReasonFormSchema,
  overtimeDenyReasonFormSchema,
  publishAdviserTemplateFormSchema,
  recordRequirementReceiptFormSchema,
  releasePlacementHoldFormSchema,
  reopenWarFormSchema,
  requirementReturnReasonFormSchema,
  reviewMoaProposalFormSchema,
  reviewRequirementFormSchema,
  reviewTimeRecordFormSchema,
  timeRecordReturnReasonFormSchema,
  certificateReceiptFormSchema,
  workPageSchema,
} from "./work-records.contract";

export type {
  ConfigureRequirementModeForm,
  ConfirmMoaCoverageForm,
  CreatePlacementHoldForm,
  DecideOvertimeForm,
  DecideWarBatchForm,
  PublishAdviserTemplateForm,
  RecordRequirementReceiptForm,
  ReleasePlacementHoldForm,
  ReopenWarForm,
  ReviewMoaProposalForm,
  ReviewRequirementForm,
  ReviewTimeRecordForm,
} from "./work-records.contract";

export type { WorkPlacementSummary } from "./application/work-records";

export {
  listNarrativeDocuments,
  downloadNarrativeDocuments,
} from "./application/narrative-documents";

export { readPef, recordPef, openPefScan } from "./application/pef";

export { exportEvaluationReport } from "./application/evaluation-export";

export { narrativeReviewSchema } from "./narrative-review.contract";

export {
  type PefStep,
  pefActionSchema,
  pefRatingSchema,
  completionDecisionSchema,
  narrativeSelectionSchema,
} from "./work-records.contract";
