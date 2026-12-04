export interface SchoolTermRange {
  endsAt: Date;
  startsAt: Date;
}

export interface SchoolCalendar {
  holidays: Date[];
  terms: SchoolTermRange[];
}

const DAY_MS = 86_400_000;

export const schoolDayKey = (date: Date) => date.toISOString().slice(0, 10);

const startOfDay = (date: Date) => {
  const day = new Date(schoolDayKey(date));

  return day.getTime();
};

export const isSchoolDay = (input: {
  date: Date;
  holidays: readonly string[];
  terms: readonly SchoolTermRange[];
}) => {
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

export const schoolDayCount = (
  input: SchoolCalendar & { from: Date; to: Date }
) => {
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
