/** One term span. A day outside every term span is a term break. */
export interface SchoolTermRange {
  endsAt: Date;
  startsAt: Date;
}

/** The school calendar that the two-school-day clock reads (BR-031). */
export interface SchoolCalendar {
  holidays: Date[];
  terms: SchoolTermRange[];
}

const DAY_MS = 86_400_000;

/**
 * The calendar date as a UTC day key.
 * A date input and a `@db.Date` column both arrive at UTC midnight.
 */
export const schoolDayKey = (date: Date): string =>
  date.toISOString().slice(0, 10);

const startOfDay = (date: Date): number => {
  const day = new Date(schoolDayKey(date));
  return day.getTime();
};

/**
 * A school day sits on a weekday, holds no holiday, and sits inside a term.
 * The clock pauses on a weekend, a holiday, and a term break (BR-031).
 */
export const isSchoolDay = (input: {
  date: Date;
  holidays: readonly string[];
  terms: readonly SchoolTermRange[];
}): boolean => {
  const key = schoolDayKey(input.date);
  const weekday = input.date.getUTCDay();
  if (weekday === 0 || weekday === 6) {
    return false;
  }
  if (input.holidays.includes(key)) {
    return false;
  }
  return input.terms.some(
    (term) =>
      schoolDayKey(term.startsAt) <= key && key <= schoolDayKey(term.endsAt)
  );
};

/**
 * Count the school days from one date to another, both ends included.
 * A record that waits more than two school days is late (ADM-D-001).
 */
export const schoolDayCount = (
  input: SchoolCalendar & { from: Date; to: Date }
): number => {
  const first = startOfDay(input.from);
  const last = startOfDay(input.to);
  if (first > last) {
    return 0;
  }
  const holidays = input.holidays.map(schoolDayKey);
  let total = 0;
  for (let time = first; time <= last; time += DAY_MS) {
    const date = new Date(time);
    if (isSchoolDay({ date, holidays, terms: input.terms })) {
      total += 1;
    }
  }
  return total;
};
