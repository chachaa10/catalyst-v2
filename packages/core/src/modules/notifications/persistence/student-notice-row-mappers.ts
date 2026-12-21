import type { StudentNotificationRecord } from "@core/modules/notifications/domain/student-notices-types";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Result } from "effect";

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
) =>
  Result.map(
    decodeRowResult(studentNotificationRowRecordSchema, rowInput),
    (row) =>
      ({
        body: row.body ?? "",
        createdAt: row.createdAt.toISOString(),
        id: row.slug,
        isRead: row.isRead,
        notificationType: row.notificationType,
        readAt: row.readAt?.toISOString() ?? null,
        subjectSlug: row.subjectSlug,
        subjectType: row.subjectType,
        title: row.title,
      }) satisfies StudentNotificationRecord
  );

export const studentNotificationRecordsOf = (
  rows: readonly StudentNotificationRowRecord[]
) => Result.all(rows.map(studentNotificationRecordOf));
