const dayInMs = 86_400_000;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

const parseIsoDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

const addDays = (iso: string, days: number) =>
  isoDate(new Date(parseIsoDate(iso).getTime() + days * dayInMs));

const weekdayLabels = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const weekDays = (weekStart: string) =>
  weekdayLabels.map((label, index) => ({
    date: addDays(weekStart, index),
    label,
  }));

export const weekStartOf = (value: string) => {
  const date = parseIsoDate(value);
  const offset = date.getUTCDay();

  return addDays(value, -offset);
};

export const mondayOf = weekStartOf;

export const nextWeek = (value: string) => addDays(weekStartOf(value), 7);

export const nextMonday = nextWeek;

export const todayIso = (now = new Date()) => isoDate(now);

export const isValidIsoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return false;
  }

  const date = parseIsoDate(value);

  return !Number.isNaN(date.getTime()) && isoDate(date) === value;
};
