export const normalizeSectionCode = (code: string) =>
  code
    .trim()
    .toUpperCase()
    .replaceAll(/[\s-]+/gu, "");

export const sectionCodeFor = (
  abbreviation: string,
  yearLevel: number,
  letter: string
) => normalizeSectionCode(`${abbreviation}${yearLevel}${letter}`);

export const sectionYearLevel = (code: string) => {
  const match = /^[A-Z]+(?<yearLevel>[34])[A-Z]+$/u.exec(
    normalizeSectionCode(code)
  );

  const yearLevel = match?.groups?.["yearLevel"];

  return yearLevel === undefined ? null : Number(yearLevel);
};

export type TermSemester = "first" | "second" | "summer";

const termSemesterSuffix: Record<TermSemester, string> = {
  first: "First Semester",
  second: "Second Semester",
  summer: "Mid Year",
};

const termSemesterCodeSuffix: Record<TermSemester, string> = {
  first: "1st",
  second: "2nd",
  summer: "Mid",
};

const daysInMonthFor = (year: number, month: number) => {
  if (month === 2) {
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

    return isLeapYear ? 29 : 28;
  }

  return [4, 6, 9, 11].includes(month) ? 30 : 31;
};

const parseTermStartDate = (startsAt: string) => {
  const match = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u.exec(
    startsAt
  );

  const yearText = match?.groups?.["year"];

  const monthText = match?.groups?.["month"];

  const dayText = match?.groups?.["day"];

  if (
    yearText === undefined ||
    monthText === undefined ||
    dayText === undefined
  ) {
    return null;
  }

  const year = Number(yearText);

  const month = Number(monthText);

  const day = Number(dayText);

  if (month < 1 || month > 12 || day < 1 || day > daysInMonthFor(year, month)) {
    return null;
  }

  return { day, month, year };
};

export const termIdentityFor = (startsAt: string, semester: TermSemester) => {
  const parsed = parseTermStartDate(startsAt);

  if (parsed === null) {
    return null;
  }

  const academicYearStart = parsed.month >= 6 ? parsed.year : parsed.year - 1;

  const academicYear = `${academicYearStart}-${academicYearStart + 1}`;

  return {
    academicYear,
    code: `${academicYear}-${termSemesterCodeSuffix[semester]}`,
    name: `${academicYear} A.Y. ${termSemesterSuffix[semester]}`,
  };
};

export const termRangeTooShortMessage =
  "End date must be at least 3 months after the start date.";

export const termRangeTooShort = (startsAt: string, endsAt: string) => {
  const start = parseTermStartDate(startsAt);
  const end = parseTermStartDate(endsAt);

  if (start === null || end === null) {
    return false;
  }

  const earliestMonthIndex = start.year * 12 + (start.month - 1) + 3;
  const earliestYear = Math.floor(earliestMonthIndex / 12);
  const earliestMonth = (earliestMonthIndex % 12) + 1;

  const earliestDay = Math.min(
    start.day,
    daysInMonthFor(earliestYear, earliestMonth)
  );

  if (end.year !== earliestYear) {
    return end.year < earliestYear;
  }

  if (end.month !== earliestMonth) {
    return end.month < earliestMonth;
  }

  return end.day < earliestDay;
};

export const termOverlapMessage = "Term dates overlap an existing term.";

export const termsOverlap = (
  startsA: string,
  endsA: string,
  startsB: string,
  endsB: string
) => startsA <= endsB && startsB <= endsA;

export interface TermDateRange {
  endsAt: string;
  id: string;
  startsAt: string;
}

export const overlapsAnyTerm = (
  startsAt: string,
  endsAt: string,
  ranges: readonly TermDateRange[],
  excludeId?: string
) =>
  startsAt !== "" &&
  endsAt !== "" &&
  ranges.some(
    (range) =>
      range.id !== excludeId &&
      termsOverlap(startsAt, endsAt, range.startsAt, range.endsAt)
  );

export interface AdviserOption {
  email: string;
  id: string;
  name: string;
}

export interface TermRow {
  archivedAt: Date | null;
  code: string;
  courseCount: number;
  endsAt: Date;
  id: string;
  name: string;
  sectionCount: number;
  semester: TermSemester;
  startsAt: Date;
  state: string;
  studentCount: number;
}

export interface TermDetail extends TermRow {
  createdAt: Date;
  updatedAt: Date;
}

export interface SectionRow {
  archivedAt: Date | null;
  code: string;
  courseCount: number;
  id: string;
  programCode: string;
  programName: string;
  studentCount: number;
  termCode: string;
  termId: string;
}

export interface SectionCourseRow {
  adviserId: string;
  archivedAt: Date | null;
  adviserName: string;
  courseCode: string;
  courseName: string;
  id: string;
  sectionCode: string;
  sectionId: string;
  studentCount: number;
}

export interface RosterEntry {
  name: string;
  studentId: string;
}

export interface SectionDetail extends SectionRow {
  courses: SectionCourseRow[];
  students: RosterEntry[];
}

export interface SectionCourseListRow extends SectionCourseRow {
  programCode: string;
  termCode: string;
}

export interface SectionCourseDetail extends SectionCourseListRow {
  students: RosterEntry[];
}

export interface StudentEnrollment {
  id: string;
  profileId: string;
  sectionCourseId: string;
  status: string;
}

export interface AuditRow {
  action: string;
  actorId: string | null;
  actorRole: string | null;
  createdAt: Date;
  id: string;
  outcome: string;
  reason: string | null;
  targetId: string | null;
  targetType: string;
}

export interface PermissionRow {
  action: string;
  allowed: boolean;
  resource: string;
  role: string;
}

export interface ProgramRow {
  abbreviation: string;
  code: string;
  id: string;
  name: string;
  ojtStartYear: number;

  ojtTargetMinutes: number | null;
  sectionCount: number;
  studentCount: number;
}

export interface CourseRow {
  code: string;
  defaultHours: number;
  id: string;
  livePlacementCount: number;
  name: string;
  programCode: string;
  programName: string;
}

export interface CreateTermInput {
  code: string;
  endsAt: Date;
  name: string;
  startsAt: Date;
  state: string;
}

export interface CreateSectionInput {
  programCode: string;
  sectionLetter: string;
  termCode: string;
}

export interface CreateSectionCourseInput {
  adviserId: string;
  courseCode: string;
  sectionId: string;
}

export interface UpdateTermInput {
  code: string;
  endsAt: Date;
  name: string;
  startsAt: Date;
}

export interface ArchiveInput {
  actorId: string;
  actorRole: string;
  id: string;
  reason: string;
}
