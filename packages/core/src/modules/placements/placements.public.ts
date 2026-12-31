import type { AnnouncementRepository } from "./application/ports/announcement-repository";
import type { OjtTemplateRepository } from "./application/ports/ojt-template-repository";
import type { PlacementReadsRepository } from "./application/ports/placement-reads-repository";
import type { PlacementWorkflowRepository } from "./application/ports/placement-workflow-repository";

export {
  PlacementConflictError,
  PlacementDatabaseError,
  PlacementForbiddenError,
  PlacementNotFoundError,
  PlacementValidationError,
  isPlacementError,
  placementConflictError,
  placementDatabaseError,
  placementErrorFromIdentity,
  placementForbiddenError,
  placementNotFoundError,
  placementValidationError,
} from "./application/placement-errors";

export type {
  PlacementConflictReason,
  PlacementDatabaseReason,
  PlacementError,
  PlacementForbiddenReason,
  PlacementNotFoundReason,
  PlacementValidationIssue,
  PlacementValidationReason,
} from "./application/placement-errors";

export type AnnouncementRepositoryContract =
  typeof AnnouncementRepository.Service;

export type {
  BroadcastAttachmentInput,
  BroadcastFiltersInput,
  BroadcastRow,
} from "./application/ports/announcement-repository";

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

export type {
  OjtTemplateKind,
  OjtTemplateVariant,
} from "./domain/ojt-template";

export {
  isEndorsementTemplateKind,
  isOjtTemplateKind,
  isOjtTemplateVariant,
  nextTemplateVersion,
  normalizedTemplateVariant,
  ojtTemplateKinds,
  ojtTemplateLabel,
  ojtTemplateLabels,
  ojtTemplateVariants,
  requiresHoursTarget,
  templateInstructionsMaxLength,
  templateInstructionsMinLength,
  templateInstructionsProblem,
  templateVariantAllowed,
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
  OutsideHostInput,
} from "./application/ports/placement-workflow-repository";

export type {
  ClearanceDecision,
  ClearanceEvidenceKind,
  ClearanceStatus,
  ClearanceSubmissionDecision,
} from "./domain/lcc-workflow";

export {
  clearanceDecisionIsComplete,
  clearanceEvidenceKinds,
  clearanceEvidenceLabels,
  clearanceStatuses,
  clearanceSubmissionDecisions,
} from "./domain/lcc-workflow";

export {
  clearanceDecisionSchema,
  clearanceEvidenceKindSchema,
  clearanceEvidenceSchema,
  clearanceStatusSchema,
  decideClearanceSchema,
  requestClearanceSchema,
} from "./placement-workflow.contract";

export type {
  DecideClearancePayload,
  RequestClearancePayload,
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
  readStudentPlacementDetail,
  readStudentSchedule,
} from "./application/records-placement";

export type {
  ClearanceState,
  PlacementStageKey,
  RecordsPlacementAction,
  RecordsPlacementAttendance,
  RecordsPlacementBlocker,
  RecordsPlacementClearance,
  RecordsPlacementHours,
  ScheduleItem,
  ScheduleItemKind,
  StudentRecordsPlacementView,
  StudentScheduleView,
} from "./domain/records-placement-view";

export {
  acknowledgeStudentAnnouncement,
  listStudentAnnouncements,
  markStudentAnnouncementRead,
  openStudentAnnouncementAttachment,
  readStudentAnnouncement,
} from "./application/announcement-feed";

export type {
  AnnouncementAttachmentAccess,
  AnnouncementAttachmentSummary,
  AnnouncementAudience,
  AnnouncementAvailability,
  AnnouncementFeedItem,
  AnnouncementFeedRecord,
  AnnouncementFeedResult,
  AnnouncementFilterAudience,
} from "./domain/announcement-feed-view";

export { AnnouncementFeedRepository } from "./application/ports/announcement-feed-repository";

export { RecordsPlacementRepository } from "./application/ports/records-placement-repository";

export { createExternalRegistrationService } from "./external-registration.service";

export type {
  CompanyStepResult,
  CreateDraftServiceInput,
  ExternalConfirmationView,
  ExternalDashboardView,
  ExternalRequestDetailView,
  ExternalRequestListItem,
  SaveCompanyStepServiceInput,
  SaveDocumentsServiceInput,
} from "./application/external-registration";

export {
  acknowledgeSchema,
  companyModes,
  dateOrderProblem,
  supervisorContactOf,
  companyStepSchema,
  createDraftNewSchema,
  createDraftVerifiedSchema,
  discardSchema,
  evidenceSchema,
  evidenceTypeLabels,
  evidenceTypes,
  externalCompanyReviewStatuses,
  externalRequestMetadataSchema,
  externalRequestStatuses,
  internshipSchema,
  newCompanySchema,
  requestIdSchema,
  supervisorSchema,
  verifiedCompanySelectionSchema,
  withdrawSchema,
} from "./domain/external-registration";

export type {
  CompanyMode,
  CompanyStepInput,
  CreateDraftNewInput,
  CreateDraftVerifiedInput,
  DuplicateMatch,
  DuplicateReason,
  EvidenceInput,
  EvidenceType,
  ExternalCompanyReviewStatus,
  ExternalRequestMetadata,
  ExternalRequestStatus,
  FeedbackSection,
  InternshipInput,
  NewCompanyInput,
  SupervisorInput,
  VerifiedCompanyOption,
  WithdrawInput,
} from "./domain/external-registration";

export type { InternalPlacement } from "./persistence/internal-confirmation";

export { confirmedPlacementCountForBranch } from "./persistence/internal-confirmation";

export {
  staffBroadcasts,
  dispatchBroadcasts,
  archiveBroadcast,
  broadcastOptions,
  broadcastSchema,
  publishBroadcast,
  setBroadcastEmail,
} from "./application/broadcasts";
