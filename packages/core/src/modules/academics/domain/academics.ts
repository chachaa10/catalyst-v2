export interface TermRow {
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

export interface SectionCourseDetail extends SectionCourseRow {
  adviserName: string;
  programCode: string;
  students: RosterEntry[];
  termCode: string;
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

export interface CreateTermInput {
  code: string;
  endsAt: Date;
  name: string;
  startsAt: Date;
  state: string;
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
