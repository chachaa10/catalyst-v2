import type { AuditInput } from "@core/modules/audit/audit.public";
import type { StudentNoticeInput } from "@core/modules/notifications/notifications.public";

export interface RecordedEvents {
  readonly audits: AuditInput[];
  readonly notices: StudentNoticeInput[];
}

export interface RecordedAuditEvents {
  readonly auditEvents: readonly AuditInput[];
}

export interface RecordedNoticeEvents {
  readonly noticeEvents: readonly StudentNoticeInput[];
}

export const createRecordedEvents = () => {
  const audits: AuditInput[] = [];
  const notices: StudentNoticeInput[] = [];

  return { audits, notices } satisfies RecordedEvents;
};
