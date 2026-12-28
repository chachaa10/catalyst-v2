const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

const manilaDateFormat = new Intl.DateTimeFormat("en-US", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Manila",
  year: "numeric",
});

const manilaTimeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

const partsToRecord = (parts: readonly Intl.DateTimeFormatPart[]) => {
  const record: Record<string, string> = {};

  for (const part of parts) {
    record[part.type] = part.value;
  }

  return record;
};

export const isValidDateOnly = (value: string) => {
  if (!dateOnlyPattern.test(value)) {
    return false;
  }

  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const dateOnlyToUtc = (value: string) => {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
};

export const utcToDateOnly = (date: Date) => {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export const addDaysToDateOnly = (value: string, days: number) =>
  utcToDateOnly(new Date(dateOnlyToUtc(value).getTime() + days * 86_400_000));

export const weekdayOfDateOnly = (value: string) =>
  dateOnlyToUtc(value).getUTCDay();

export const startOfWeekDateOnly = (value: string) => {
  const weekday = weekdayOfDateOnly(value);

  return addDaysToDateOnly(value, -weekday);
};

export const endOfWeekDateOnly = (weekStart: string) =>
  addDaysToDateOnly(weekStart, 6);

export const startOfWeek = (date: Date) =>
  dateOnlyToUtc(startOfWeekDateOnly(utcToDateOnly(date)));

export const endOfWeek = (weekStart: Date) =>
  dateOnlyToUtc(endOfWeekDateOnly(utcToDateOnly(weekStart)));

export const manilaDateOnly = (now: Date) => {
  const record = partsToRecord(manilaDateFormat.formatToParts(now));

  return `${record["year"] ?? "1970"}-${record["month"] ?? "01"}-${record["day"] ?? "01"}`;
};

export const manilaDateTimeParts = (now: Date) => {
  const date = manilaDateOnly(now);
  const record = partsToRecord(manilaTimeFormat.formatToParts(now));
  const hour = Number(record["hour"] ?? "0");
  const minute = Number(record["minute"] ?? "0");

  return { date, minuteOfDay: hour * 60 + minute };
};
