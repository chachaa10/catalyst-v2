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

  profileId: string | null;
  status: DataRequestStatus;

  studentId: string | null;
  studentName: string;
  type: DataRequestType;
}

export const schoolDayKey = (date: Date) => date.toISOString().slice(0, 10);

export const schoolDaysBetween = (
  start: Date,
  end: Date,
  holidays: ReadonlySet<string>
) => {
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

const dataRequestTypeStrings: readonly string[] = dataRequestTypes;
const dataRequestStatusStrings: readonly string[] = dataRequestStatuses;
const dataRequestDecisionStrings: readonly string[] = dataRequestDecisions;

export const isDataRequestType = (value: string): value is DataRequestType =>
  dataRequestTypeStrings.includes(value);

export const isDataRequestStatus = (
  value: string
): value is DataRequestStatus => dataRequestStatusStrings.includes(value);

export const isDataRequestDecision = (
  value: string
): value is DataRequestDecision => dataRequestDecisionStrings.includes(value);
