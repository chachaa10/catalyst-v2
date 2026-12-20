export const notificationStatuses = ["queued", "sent", "failed"] as const;

export type NotificationStatus = (typeof notificationStatuses)[number];

export const notificationOutboxType = "notification.send";

export const adminNoticeTemplates = {
  companySubmission: "admin_company_submission",
  dataRequest: "admin_data_request",
  expiryWarning: "admin_expiry_warning",
  membershipRequest: "admin_membership_request",
} as const;

export type AdminNoticeTemplate =
  (typeof adminNoticeTemplates)[keyof typeof adminNoticeTemplates];

export const studentNoticeTemplates = {
  clearanceCleared: "student_clearance_cleared",
  studentAnnouncement: "student_announcement",
  clearanceReturned: "student_clearance_returned",
  narrativeAccepted: "student_narrative_accepted",
  narrativeReturned: "student_narrative_returned",
  offerExpired: "student_offer_expired",
  warRecorded: "student_war_recorded",
  warReturned: "student_war_returned",
} as const;

export type StudentNoticeTemplate =
  (typeof studentNoticeTemplates)[keyof typeof studentNoticeTemplates];

const notificationTypes = {
  admin_company_submission: "company_verification",
  admin_data_request: "correction_request",
  admin_expiry_warning: "deadline",
  admin_membership_request: "employer_claim",
  student_announcement: "announcement",
  student_clearance_cleared: "document_review",
  student_clearance_returned: "document_review",
  student_narrative_accepted: "document_review",
  student_narrative_returned: "document_review",
  student_offer_expired: "offer",
  student_war_recorded: "weekly_report_review",
  student_war_returned: "weekly_report_review",
} as const;

export type NotificationTypeKey =
  | (typeof notificationTypes)[keyof typeof notificationTypes]
  | "new_message";

const notificationTypeEntries: readonly (readonly [
  string,
  NotificationTypeKey,
])[] = Object.entries(notificationTypes);

export const notificationTypeForTemplate = (template: string) =>
  notificationTypeEntries.find(([key]) => key === template)?.[1] ??
  "new_message";

const studentNoticeSubjects: Record<StudentNoticeTemplate, string> = {
  [studentNoticeTemplates.clearanceCleared]: "You are cleared to start OJT",
  [studentNoticeTemplates.studentAnnouncement]:
    "New notice for <sectionCode>: <title>",
  [studentNoticeTemplates.clearanceReturned]:
    "Your initial folder needs a correction",
  [studentNoticeTemplates.narrativeAccepted]:
    "Your Narrative Report was accepted",
  [studentNoticeTemplates.narrativeReturned]:
    "Your Narrative Report needs a correction",
  [studentNoticeTemplates.offerExpired]: "Your offer expired",
  [studentNoticeTemplates.warRecorded]: "Your WAR for week <week> was recorded",
  [studentNoticeTemplates.warReturned]:
    "Your WAR for week <week> needs a correction",
};

const studentNoticeBodies: Record<StudentNoticeTemplate, string> = {
  [studentNoticeTemplates.clearanceCleared]:
    "Your initial folder is cleared. The OJT office opens your placement. Open Catalyst to read the placement record before you start.",
  [studentNoticeTemplates.clearanceReturned]:
    "Your initial folder needs a correction. Open Catalyst, read the reason, and submit the full corrected set.",
  [studentNoticeTemplates.narrativeAccepted]:
    "Your Narrative Report is accepted. The OJT office holds the last record. Open Catalyst to read the record.",
  [studentNoticeTemplates.narrativeReturned]:
    "Your Narrative Report needs a correction. Open Catalyst, read the reason, and submit the corrected report.",
  [studentNoticeTemplates.offerExpired]:
    "Your offer passed its answer deadline. Open Catalyst to read the application state.",
  [studentNoticeTemplates.studentAnnouncement]:
    "Your section has a new notice: <title>. Open Catalyst to read it.",
  [studentNoticeTemplates.warRecorded]:
    "Your signed weekly report for week <week> is recorded. The recorded hours count toward the program target.",
  [studentNoticeTemplates.warReturned]:
    "Your signed weekly report for week <week> needs a correction. Open Catalyst, read the reason, and upload a newly signed report.",
};

const adminNoticeBodies: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]:
    "<company> sent a company registration. Open the review queue to read the evidence.",
  [adminNoticeTemplates.dataRequest]:
    "<studentId> sent a data request. Open Output to read and decide it.",
  [adminNoticeTemplates.expiryWarning]:
    "<company> holds a <document> that ends on <date>. Ask for the new file before the end date.",
  [adminNoticeTemplates.membershipRequest]:
    "<employer> asks to join <company>. Open the memberships screen to decide the request.",
};

const noticeBodies = {
  ...studentNoticeBodies,
  ...adminNoticeBodies,
} satisfies Record<string, string>;

const adminNoticeSubjects: Record<AdminNoticeTemplate, string> = {
  [adminNoticeTemplates.companySubmission]: "New company account: <company>",
  [adminNoticeTemplates.dataRequest]: "New data request: <studentId>",
  [adminNoticeTemplates.expiryWarning]:
    "Expiry warning: <company> <document> ends <date>",
  [adminNoticeTemplates.membershipRequest]:
    "New membership request: <employer> for <company>",
};

const noticeSubjects = {
  ...adminNoticeSubjects,
  ...studentNoticeSubjects,
} satisfies Record<string, string>;

const fill = (templateText: string, variables: Record<string, string>) => {
  let text = templateText;

  for (const [key, value] of Object.entries(variables)) {
    text = text.replaceAll(`<${key}>`, value);
  }

  return text;
};

const renderFrom = (
  templates: Record<string, string>,
  template: string,
  variables: Record<string, string>,
  fallback: string
) => {
  const text = templates[template];

  return text === undefined || text.length === 0
    ? fallback
    : fill(text, variables);
};

export const renderNoticeSubject = (
  template: string,
  variables: Record<string, string>
) => renderFrom(noticeSubjects, template, variables, "Portal notice");

export const renderNoticeBody = (
  template: string,
  variables: Record<string, string>
) =>
  renderFrom(
    noticeBodies,
    template,
    variables,
    "Open Catalyst to read the notice."
  );

export const noticeContentOf = (input: {
  template: string;
  variables: Record<string, string>;
}) => ({
  body: renderNoticeBody(input.template, input.variables),
  notificationType: notificationTypeForTemplate(input.template),
  title: renderNoticeSubject(input.template, input.variables),
});

export interface NotificationRow {
  attempts: number;

  body: string;
  createdAt: string;
  error: string | null;
  id: string;
  readAt: string | null;
  recipientEmail: string;
  relatedId: string | null;
  relatedType: string | null;
  sentAt: string | null;
  status: NotificationStatus;
  subject: string;
  template: string;
  userId: string;
}

export interface AdminNoticeRecipient {
  email: string;
  userId: string;
}

export interface StudentNoticeInput {
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: StudentNoticeTemplate;
  variables: Record<string, string>;
}

export interface AdminNoticeInput {
  recipient: AdminNoticeRecipient;
  relatedId: string | null;
  relatedType: string | null;
  template: AdminNoticeTemplate;
  variables: Record<string, string>;
}

export interface NoticeOutboxPayload {
  recipientEmail: string;
  recipientUserId: string;
  relatedId: string | null;
  relatedType: string | null;
  template: string;
  variables: Record<string, string>;
}

export const adminNoticeEvent = (input: AdminNoticeInput) => ({
  payload: {
    recipientEmail: input.recipient.email,
    recipientUserId: input.recipient.userId,
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  } satisfies NoticeOutboxPayload,
  type: notificationOutboxType,
});

export const studentNoticeEvent = (input: StudentNoticeInput) => ({
  payload: {
    recipientEmail: input.recipient.email,
    recipientUserId: input.recipient.userId,
    relatedId: input.relatedId,
    relatedType: input.relatedType,
    template: input.template,
    variables: input.variables,
  } satisfies NoticeOutboxPayload,
  type: notificationOutboxType,
});

export const noticeRetryDelaysMinutes = [1, 5, 15] as const;

export const noticeLeaseDurationMs = 5 * 60_000;

export const noticeLeaseExpiresAt = (now: Date) =>
  new Date(now.getTime() + noticeLeaseDurationMs);

export const noticeMaxAttempts = 5;

export const noticeRetryDelayMinutesFor = (attempt: number) => {
  const index = Math.min(
    Math.max(attempt - 1, 0),
    noticeRetryDelaysMinutes.length - 1
  );

  return noticeRetryDelaysMinutes[index] ?? 15;
};

export const noticeRetryAt = (input: { attempt: number; now: Date }) =>
  new Date(
    input.now.getTime() + noticeRetryDelayMinutesFor(input.attempt) * 60_000
  );

export const badAddressReason = "bad address";

export const notificationAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const isNotificationStatus = (
  value: string
): value is NotificationStatus =>
  notificationStatuses.some((status) => status === value);

export const notificationStatusForJob = (jobStatus: string) => {
  if (jobStatus === "completed") {
    return "sent";
  }

  if (jobStatus === "failed") {
    return "failed";
  }

  return "queued";
};

export const canRetryNotice = (status: NotificationStatus) =>
  status === "failed";

export const selectNoticePage = (
  rows: readonly NotificationRow[],
  input: { limit?: number; status?: NotificationStatus | null }
) => {
  const filtered =
    input.status === null || input.status === undefined
      ? rows
      : rows.filter((row) => row.status === input.status);

  return filtered.slice(0, Math.min(Math.max(input.limit ?? 50, 1), 200));
};
