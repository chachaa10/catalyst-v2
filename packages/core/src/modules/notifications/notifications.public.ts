export {
  NotificationConflictError,
  NotificationDatabaseError,
  NotificationForbiddenError,
  NotificationNotFoundError,
  NotificationUnavailableError,
  NotificationValidationError,
  isNotificationError,
  notificationConflictError,
  notificationDatabaseError,
  notificationErrorFromIdentity,
  notificationForbiddenError,
  notificationNotFoundError,
  notificationUnavailableError,
  notificationValidationError,
} from "./application/notification-errors";

export type {
  NotificationConflictReason,
  NotificationDatabaseReason,
  NotificationError,
  NotificationForbiddenReason,
  NotificationNotFoundReason,
  NotificationUnavailableReason,
  NotificationValidationReason,
} from "./application/notification-errors";

export {
  deliverNoticeOutbox,
  queueAdminNotice,
  recordNoticeDelivery,
} from "./application/admin-notices";

export { sendQueuedNotices } from "./application/deliver-notices";

export { relayDueNotices } from "./application/relay-notices";

export { relayEmailJobs } from "./application/relay-email-jobs";

export type { EmailJobSendResult } from "./application/relay-email-jobs";

export type { NoticeSendResult } from "./application/deliver-notices";

export {
  queueRepresentativeNotice,
  deliverBroadcast,
  queueStudentNotice,
  queueTransactionalEmail,
} from "./application/notice-outbox";

export { NoticeMailer } from "./application/ports/notice-mailer";

export type {
  NoticeMailerContract,
  NoticeMessage,
  NoticeSendOptions,
} from "./application/ports/notice-mailer";

export {
  listFailedNotices,
  listNoticesByStatus,
  listOwnNotices,
  markNoticesRead,
  readNoticeCounts,
  readNoticeRecipientEmail,
  retryNotice,
} from "./application/notices";

export {
  openInboxAttachment,
  readAnnouncementInquiryContext,
  readInboxContexts,
  readInboxList,
  readInboxThread,
  sendInboxMessage,
  startAnnouncementInquiry,
  startOrResumeInboxThread,
} from "./application/inbox-use-cases";

export type {
  AnnouncementInquiryContextResult,
  AnnouncementInquiryContextView,
  AnnouncementInquiryStartResult,
  AnnouncementInquiryThreadResult,
  InboxAttachmentMetaInput,
  InboxAttachmentRecord,
  InboxAttachmentView,
  InboxAudience,
  InboxCategory,
  InboxContextView,
  InboxLastMessageRecord,
  InboxListView,
  InboxMessageRecord,
  InboxMessageView,
  InboxParticipantRecord,
  InboxParticipantSeed,
  InboxParticipantView,
  InboxStartResult,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
  InboxThreadListItem,
  InboxThreadView,
  InboxView,
} from "./domain/inbox-types";

export {
  announcementConversationAvailability,
  announcementMatchesEnrollment,
  formatInboxDate,
  inboxAttachmentLimit,
  inboxAttachmentMimeTypes,
  inboxBodyMaxLength,
  inboxCategories,
  inboxCategoryForSubject,
  inboxCategoryLabels,
  inboxParticipantRoleFor,
  inboxStatusLabel,
  inboxViewLabels,
  inboxViews,
  isInboxCategory,
  isInboxView,
  placementRequestTypeLabel,
  previewMessageBody,
  threadClosedReason,
} from "./domain/inbox-types";

export {
  announcementInquirySchema,
  decodeInboxSend,
  inboxAboutSchema,
  inboxAttachmentMetaSchema,
  inboxAttachmentsSchema,
  inboxCategorySchema,
  inboxSearchSchema,
  inboxSendSchema,
  inboxStartSchema,
  inboxViewSchema,
  noticeActionSchema,
  noticeQuerySchema,
  noticeRetrySchema,
} from "./inbox-contract";

export type {
  AnnouncementInquiryPayload,
  InboxSendPayload,
  NoticeActionPayload,
  NoticeRetryPayload,
} from "./inbox-contract";

export {
  listStudentNotices,
  markStudentNoticeRead,
  markStudentNoticesRead,
  openStudentNotice,
} from "./application/student-notices-use-cases";

export {
  isStudentNoticeCategoryKey,
  isStudentNoticeView,
  normalizeNoticeDate,
  normalizeNoticeSubjectType,
  noticeDateBounds,
  studentNoticeCategoryDefinitions,
  studentNoticeCategoryForType,
  studentNoticeCategoryKeys,
  studentNoticeCategoryLabel,
  studentNoticeRecordPath,
  studentNoticeViews,
  studentNoticeMatchesSearch,
} from "./domain/student-notices-types";

export type {
  StudentNoticeCategoryKey,
  StudentNoticeItemView,
  StudentNoticeListView,
  StudentNotificationRecord,
  StudentNoticeView,
} from "./domain/student-notices-types";

export {
  EmailQueue,
  emailOutcomeLastError,
  emailQueueRetryDecision,
} from "./application/email-queue";

export type {
  EmailDeliveryOutcome,
  EmailQueueServiceContract,
  EmailRetryClass,
} from "./application/email-queue";

export { EmailQueueRepository } from "./application/ports/email-queue-repository";

export type {
  EmailQueueClaimInput,
  EmailQueueJobRecord,
  EmailQueueJobStatus,
  EmailQueueOutcomeInput,
  EmailQueueReleaseInput,
  EmailQueueRepositoryContract,
} from "./application/ports/email-queue-repository";

export { InboxReadsRepository } from "./application/ports/inbox-reads-repository";

export type { InboxReadsRepositoryContract } from "./application/ports/inbox-reads-repository";

export { InboxWritesRepository } from "./application/ports/inbox-writes-repository";

export type { InboxWritesRepositoryContract } from "./application/ports/inbox-writes-repository";

export { NoticeOutboxRepository } from "./application/ports/notice-outbox-repository";

export type {
  NoticeOutboxEvent,
  NoticeOutboxRepositoryContract,
  PendingNotification,
  TransactionalEmailJobInput,
} from "./application/ports/notice-outbox-repository";

export { NoticeReadsRepository } from "./application/ports/notice-reads-repository";

export type { NoticeReadsRepositoryContract } from "./application/ports/notice-reads-repository";

export { NoticeRelayRepository } from "./application/ports/notice-relay-repository";

export type {
  NoticeDeliveryJob,
  NoticeDeliveryOutcome,
  NoticeRelayRepositoryContract,
} from "./application/ports/notice-relay-repository";

export { StudentNoticesRepository } from "./application/ports/student-notices-repository";

export type {
  StudentNoticeSubjectLookup,
  StudentNoticesRepositoryContract,
} from "./application/ports/student-notices-repository";

export type {
  AdminNoticeInput,
  AdminNoticeRecipient,
  AdminNoticeTemplate,
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
  RepresentativeNoticeInput,
  RepresentativeNoticeTemplate,
  StudentNoticeInput,
  StudentNoticeTemplate,
} from "./domain/notification";

export {
  adminNoticeEvent,
  adminNoticeTemplates,
  badAddressReason,
  canRetryNotice,
  isMessageNoticeTemplate,
  isNotificationStatus,
  messageEmailEnabledFromSetting,
  messageEmailSettingKey,
  messageNoticeTemplates,
  noticeContentOf,
  noticeLeaseDurationMs,
  noticeLeaseExpiresAt,
  noticeMaxAttempts,
  noticeRetryAt,
  noticeRetryDelayMinutesFor,
  notificationOutboxType,
  notificationStatusForJob,
  notificationStatuses,
  notificationTypeForTemplate,
  representativeNoticeEvent,
  representativeNoticeTemplates,
  studentNoticeEvent,
  studentNoticeTemplates,
  noticeRetryDelaysMinutes,
  renderNoticeBody,
  renderNoticeSubject,
  selectNoticePage,
} from "./domain/notification";

export {
  readActiveAlerts,
  readEmailSettings,
  updateEmailSettings,
  observeSystemHealth,
  readSystemHealth,
} from "./application/system-health";
