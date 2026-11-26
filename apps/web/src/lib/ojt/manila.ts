/**
 * The school works in Asia/Manila. The event store holds UTC.
 *
 * A browser date or time input holds a wall clock. `new Date("2026-01-12T08:30")`
 * reads that wall clock in the time zone of the server, so the screen writes the
 * Manila offset itself. The Philippines has one fixed offset and no daylight
 * saving, so the shift below is exact.
 */

export const manilaTimeZone = "Asia/Manila";

const offsetMs = 8 * 60 * 60 * 1000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?<seconds>:\d{2})?$/u;

const dateFormatter = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  timeZone: manilaTimeZone,
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  timeZone: manilaTimeZone,
  year: "numeric",
});

const toDate = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Show an instant as a Manila date, for example `12 Jan 2026`. */
export const formatManilaDate = (value: string | null | undefined) => {
  const date = toDate(value);
  return date === null ? "Not set" : dateFormatter.format(date);
};

/** Show an instant as a Manila date and time, for example `12 Jan 2026, 8:30 AM`. */
export const formatManilaDateTime = (value: string | null | undefined) => {
  const date = toDate(value);
  return date === null ? "Not set" : dateTimeFormatter.format(date);
};

/** The Manila wall clock of an instant, as a `date` input reads it. */
export const toManilaDateInput = (value: string | null | undefined) => {
  const date = toDate(value);
  if (date === null) {
    return "";
  }
  return new Date(date.getTime() + offsetMs).toISOString().slice(0, 10);
};

/** The Manila wall clock of an instant, as a `datetime-local` input reads it. */
export const toManilaDateTimeInput = (value: string | null | undefined) => {
  const date = toDate(value);
  if (date === null) {
    return "";
  }
  return new Date(date.getTime() + offsetMs).toISOString().slice(0, 16);
};

/** Today in Manila, as a `date` input reads it. */
export const todayManilaDate = (now: Date = new Date()) =>
  new Date(now.getTime() + offsetMs).toISOString().slice(0, 10);

const isCalendarDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

/** Read a `date` input as the Manila midnight of that day. */
export const manilaDateToIso = (value: string): string | null => {
  const clean = value.trim();
  if (!datePattern.test(clean) || !isCalendarDate(clean)) {
    return null;
  }
  return `${clean}T00:00:00+08:00`;
};

/** Read a `datetime-local` input as that Manila time. */
export const manilaDateTimeToIso = (value: string): string | null => {
  const clean = value.trim();
  if (!dateTimePattern.test(clean)) {
    return null;
  }
  const [datePart, timePart] = clean.split("T");
  if (!datePart || !timePart || !isCalendarDate(datePart)) {
    return null;
  }
  const [hours, minutes] = timePart.split(":").map(Number);
  if (
    hours === undefined ||
    minutes === undefined ||
    hours > 23 ||
    minutes > 59
  ) {
    return null;
  }
  const seconds = timePart.length === 8 ? timePart.slice(6, 8) : "00";
  return `${datePart}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${seconds}+08:00`;
};
