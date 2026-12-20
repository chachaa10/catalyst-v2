import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import { decodeRow } from "@core/shared/persistence-row";

import { studentNotificationRowRecordSchema } from "./notification-row-schemas";

export interface StudentNotificationRowRecord {
  body: string | null;
  createdAt: Date;
  id: bigint;
  isRead: boolean;
  notificationType: string;
  readAt: Date | null;
  slug: string;
  subjectSlug: string | null;
  subjectType: string | null;
  title: string;
}

export const studentNotificationRecordOf = (
  rowInput: StudentNotificationRowRecord
) => {
  const row = decodeRow(studentNotificationRowRecordSchema, rowInput);

  return {
    body: row.body ?? "",
    createdAt: row.createdAt.toISOString(),
    id: row.slug,
    isRead: row.isRead,
    notificationType: row.notificationType,
    readAt: row.readAt?.toISOString() ?? null,
    subjectSlug: row.subjectSlug,
    subjectType: row.subjectType,
    title: row.title,
  } satisfies StudentNotificationRecord;
};

export const studentNotificationRecordsOf = (
  rows: readonly StudentNotificationRowRecord[]
) => rows.map(studentNotificationRecordOf);
