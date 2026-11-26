const dayInMs = 86_400_000;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const parseIsoDate = (value: string) =>
  new Date(`${value}T00:00:00.000Z`);

export const addDays = (iso: string, days: number) =>
  isoDate(new Date(parseIsoDate(iso).getTime() + days * dayInMs));

export const weekdayLabels = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** The seven dated rows of one reporting week. */
export const weekDays = (weekStart: string) =>
  weekdayLabels.map((label, index) => ({
    date: addDays(weekStart, index),
    label,
  }));

/** The Monday of the week that holds the given day. */
export const mondayOf = (value: string) => {
  const date = parseIsoDate(value);
  const offset = (date.getUTCDay() + 6) % 7;
  return addDays(value, -offset);
};

export const nextMonday = (value: string) => addDays(mondayOf(value), 7);

export const todayIso = (now = new Date()) => isoDate(now);

export const isValidIsoDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  !Number.isNaN(parseIsoDate(value).getTime());
