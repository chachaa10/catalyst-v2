export {
  deliverNoticeOutbox,
  queueAdminNotice,
  recordNoticeDelivery,
} from "./application/admin-notices";
export { sendQueuedNotices } from "./application/deliver-notices";
export type { NoticeSendResult } from "./application/deliver-notices";
export { NoticeMailer } from "./application/ports/notice-mailer";
export type {
  NoticeMailerShape,
  NoticeMessage,
} from "./application/ports/notice-mailer";
export {
  listFailedNotices,
  listNoticesByStatus,
  listOwnNotices,
  markNoticesRead,
  readNoticeCounts,
  retryNotice,
} from "./application/notices";
export { NotificationsRepository } from "./application/ports/notifications-repository";
export type {
  NoticeOutboxEvent,
  NotificationsRepositoryShape,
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
