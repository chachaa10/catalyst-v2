/**
 * A student data subject request.
 * The admin decides within 10 school days with a reason and the action taken.
 */
export const dataRequestTypes = [
  "access",
  "correction",
  "deletion",
  "objection",
  "blocking",
  "portability",
  "complaint",
] as const;

export type DataRequestType = (typeof dataRequestTypes)[number];

export const dataRequestStatuses = [
  "submitted",
  "approved",
  "rejected",
] as const;

export type DataRequestStatus = (typeof dataRequestStatuses)[number];

export const dataRequestDecisions = ["approved", "rejected"] as const;

export type DataRequestDecision = (typeof dataRequestDecisions)[number];

export const dataRequestReasonMinLength = 10;
export const dataRequestReasonMaxLength = 500;
export const dataRequestSchoolDayLimit = 10;

export interface DataRequestRow {
  actionTaken: string | null;
  ageSchoolDays: number;
  createdAt: string;
  decidedAt: string | null;
  decidedByName: string | null;
  decision: string | null;
  details: string;
  id: string;
  overdue: boolean;
  /// Empty when the request came by email with no student record.
  profileId: string | null;
  status: DataRequestStatus;
  /// Empty when the request came by email with no student record.
  studentId: string | null;
  studentName: string;
  type: DataRequestType;
}

/** The school day key. A holiday on the key does not count. */
export const schoolDayKey = (date: Date): string =>
  date.toISOString().slice(0, 10);

/**
 * Count the school days after the start day and up to the end day.
 * Saturday and Sunday do not count. A holiday does not count.
 */
export const schoolDaysBetween = (
  start: Date,
  end: Date,
  holidays: ReadonlySet<string>
): number => {
  const cursor = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  );
  const last = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate()
  );
  let days = 0;
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  while (cursor.getTime() <= last) {
    const weekday = cursor.getUTCDay();
    const key = schoolDayKey(cursor);
    if (weekday !== 0 && weekday !== 6 && !holidays.has(key)) {
      days += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
};

export const isDataRequestType = (value: string): value is DataRequestType =>
  (dataRequestTypes as readonly string[]).includes(value);

export const isDataRequestStatus = (
  value: string
): value is DataRequestStatus =>
  (dataRequestStatuses as readonly string[]).includes(value);

export const isDataRequestDecision = (
  value: string
): value is DataRequestDecision =>
  (dataRequestDecisions as readonly string[]).includes(value);
