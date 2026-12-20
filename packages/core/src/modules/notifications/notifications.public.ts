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

export type { NoticeSendResult } from "./application/deliver-notices";

export { queueStudentNotice } from "./application/notice-outbox";

export { NoticeMailer } from "./application/ports/notice-mailer";

export type { NoticeMessage } from "./application/ports/notice-mailer";

export {
  listFailedNotices,
  listNoticesByStatus,
  listOwnNotices,
  markNoticesRead,
  readNoticeCounts,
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
  InboxParticipantView,
  InboxStartResult,
  InboxSubjectResolution,
  InboxThreadCandidateRecord,
  InboxThreadListItem,
  InboxThreadView,
  InboxView,
} from "./domain/inbox-types";

export {
  formatInboxDate,
  inboxAttachmentLimit,
  inboxAttachmentMimeTypes,
  inboxBodyMaxLength,
  inboxCategories,
  inboxCategoryForSubject,
  inboxCategoryLabels,
  inboxStatusLabel,
  inboxViewLabels,
  inboxViews,
  isInboxCategory,
  isInboxView,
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
  noticeDateBounds,
  studentNoticeCategoryDefinitions,
  studentNoticeCategoryForType,
  studentNoticeCategoryKeys,
  studentNoticeCategoryLabel,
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

export { NotificationsRepository } from "./application/ports/notifications-repository";

export type {
  NoticeOutboxEvent,
  NotificationsRepositoryContract,
  PendingNotification,
} from "./application/ports/notifications-repository";

export type {
  AdminNoticeInput,
  AdminNoticeRecipient,
  AdminNoticeTemplate,
  NotificationRow,
  NotificationStatus,
  NoticeOutboxPayload,
  StudentNoticeInput,
  StudentNoticeTemplate,
} from "./domain/notification";

export type { NoticeClient } from "./persistence/prisma-notice-outbox";

export { appendNoticeOutbox } from "./persistence/prisma-notice-outbox";

export {
  adminNoticeEvent,
  adminNoticeTemplates,
  badAddressReason,
  isNotificationStatus,
  notificationOutboxType,
  notificationStatuses,
  studentNoticeEvent,
  studentNoticeTemplates,
  noticeRetryDelaysMinutes,
  renderNoticeBody,
  renderNoticeSubject,
} from "./domain/notification";
