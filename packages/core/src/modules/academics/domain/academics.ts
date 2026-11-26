export const normalizeSectionCode = (code: string): string =>
  code
    .trim()
    .toUpperCase()
    .replaceAll(/[\s-]+/gu, "");

export const sectionYearLevel = (code: string): number | null => {
  const match = /^[A-Z]+(?<yearLevel>[34])[A-Z]+$/u.exec(
    normalizeSectionCode(code)
  );
  const yearLevel = match?.groups?.yearLevel;

  return yearLevel ? Number(yearLevel) : null;
};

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
  code: string;
  id: string;
  name: string;
  ojtStartYear: number;
  /** The school hours target. `null` means the school did not confirm it. */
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

export interface HolidayRow {
  date: Date;
  id: string;
  name: string;
  termCode: string;
  termId: string;
}

export interface CreateTermInput {
  code: string;
  endsAt: Date;
  name: string;
  startsAt: Date;
  state: string;
}

export interface AddHolidayInput {
  actorId: string;
  actorRole: string;
  date: Date;
  name: string;
  termId: string;
}

export interface CreateSectionInput {
  code: string;
  programCode: string;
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
