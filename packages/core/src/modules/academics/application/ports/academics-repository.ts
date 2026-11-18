import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  AdviserOption,
  ArchiveInput,
  AuditRow,
  CourseRow,
  CreateSectionCourseInput,
  CreateSectionInput,
  CreateTermInput,
  HolidayRow,
  PermissionRow,
  ProgramRow,
  SectionCourseDetail,
  SectionCourseListRow,
  SectionDetail,
  SectionRow,
  StudentEnrollment,
  TermDetail,
  TermRow,
  UpdateTermInput,
} from "../../domain/academics";
import type { SchoolCalendar } from "../../domain/school-days";

export interface AcademicsRepositoryShape {
  readonly listTerms: (filter: {
    archive?: string;
    search: string;
    state: string;
  }) => Effect.Effect<TermRow[], AppError>;
  readonly getTerm: (id: string) => Effect.Effect<TermDetail | null, AppError>;
  readonly findActiveTerm: () => Effect.Effect<TermDetail | null, AppError>;
  readonly createTerm: (
    input: CreateTermInput & { actorId: string; actorRole: string }
  ) => Effect.Effect<TermDetail, AppError>;
  readonly setTermState: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    note: string;
    state: string;
  }) => Effect.Effect<TermDetail, AppError>;
  readonly updateTerm: (
    input: UpdateTermInput & {
      actorId: string;
      actorRole: string;
      id: string;
    }
  ) => Effect.Effect<TermDetail, AppError>;
  readonly archiveTerm: (
    input: ArchiveInput
  ) => Effect.Effect<TermDetail, AppError>;
  readonly restoreTerm: (
    input: ArchiveInput
  ) => Effect.Effect<TermDetail, AppError>;
  readonly listSections: (filter: {
    archive?: string;
    programCode: string;
    search: string;
    termCode: string;
  }) => Effect.Effect<SectionRow[], AppError>;
  readonly getSection: (
    id: string
  ) => Effect.Effect<SectionDetail | null, AppError>;
  readonly createSection: (
    input: CreateSectionInput & { actorId: string }
  ) => Effect.Effect<SectionDetail, AppError>;
  readonly updateSection: (input: {
    actorId: string;
    actorRole: string;
    code: string;
    id: string;
  }) => Effect.Effect<SectionDetail, AppError>;
  readonly archiveSection: (
    input: ArchiveInput
  ) => Effect.Effect<SectionDetail, AppError>;
  readonly restoreSection: (
    input: ArchiveInput
  ) => Effect.Effect<SectionDetail, AppError>;
  readonly getSectionCourse: (
    id: string
  ) => Effect.Effect<SectionCourseDetail | null, AppError>;
  readonly listSectionCourses: (filter: {
    search: string;
  }) => Effect.Effect<SectionCourseListRow[], AppError>;
  readonly createSectionCourse: (
    input: CreateSectionCourseInput & { actorId: string }
  ) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly assignSectionCourse: (input: {
    actorId: string;
    profileId: string;
    sectionCourseId: string;
  }) => Effect.Effect<StudentEnrollment, AppError>;
  readonly reassignAdviser: (input: {
    actorId: string;
    adviserId: string;
    id: string;
    reason: string;
  }) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly archiveSectionCourse: (
    input: ArchiveInput
  ) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly restoreSectionCourse: (
    input: ArchiveInput
  ) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly auditFor: (
    targetType: string,
    targetId: string
  ) => Effect.Effect<AuditRow[], AppError>;
  readonly listPrograms: () => Effect.Effect<ProgramRow[], AppError>;
  readonly setProgramOjtStart: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    ojtStartYear: number;
  }) => Effect.Effect<ProgramRow, AppError>;
  readonly listCourses: () => Effect.Effect<CourseRow[], AppError>;
  readonly updateCourseHours: (input: {
    actorId: string;
    actorRole: string;
    hours: number;
    id: string;
  }) => Effect.Effect<CourseRow, AppError>;
  readonly listHolidays: (
    termId: string
  ) => Effect.Effect<HolidayRow[], AppError>;
  readonly addHoliday: (input: {
    actorId: string;
    actorRole: string;
    date: Date;
    name: string;
    termId: string;
  }) => Effect.Effect<HolidayRow, AppError>;
  readonly removeHoliday: (input: {
    actorId: string;
    actorRole: string;
    id: string;
  }) => Effect.Effect<HolidayRow, AppError>;
  readonly readSchoolCalendar: () => Effect.Effect<SchoolCalendar, AppError>;
  readonly listAdvisers: () => Effect.Effect<AdviserOption[], AppError>;
  readonly listPermissions: () => Effect.Effect<PermissionRow[], AppError>;
  readonly savePermissions: (input: {
    actorId: string;
    grants: PermissionRow[];
  }) => Effect.Effect<PermissionRow[], AppError>;
}

export class AcademicsRepository extends Context.Service<
  AcademicsRepository,
  AcademicsRepositoryShape
>()("catalyst-v2/academics/AcademicsRepository") {}
