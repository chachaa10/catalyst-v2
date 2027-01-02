import type { AcademicsError } from "@core/modules/academics/application/academics-errors";
import type { CohortError } from "@core/modules/academics/application/errors/cohort-errors";
import type {
  AdviserOption,
  ArchiveInput,
  AuditRow,
  CourseRow,
  CreateSectionCourseInput,
  CreateSectionInput,
  CreateTermInput,
  ProgramRow,
  SectionCourseDetail,
  SectionCourseListRow,
  SectionDetail,
  SectionRow,
  StudentEnrollment,
  TermDateRange,
  TermDetail,
  TermRow,
  UpdateTermInput,
} from "@core/modules/academics/domain/academics";
import type { SchoolCalendar } from "@core/modules/academics/domain/school-days";
import type { AuditOutcome } from "@core/shared/audit-outcome";
import type { PageInput, PageResult } from "@core/shared/page";
import { Context } from "effect";
import type { Effect } from "effect";

type RepositoryEffect<A> = Effect.Effect<A, AcademicsError>;

export type { AuditOutcome } from "@core/shared/audit-outcome";

export interface ProgramAdviserAssignment {
  readonly adviserId: string;
  readonly adviserName: string;
  readonly id: string;
  readonly programCode: string;
  readonly programName: string;
  readonly studentCount: number;
  readonly termCode: string;
}

export interface AdviserScopeKey {
  readonly programCode: string;
  readonly sectionId?: string | null | undefined;
  readonly termCode: string;
}

export interface StudentAcademicScopeKey {
  readonly programCode: string;
  readonly sectionId: string | null;
  readonly termCode: string;
}

export interface AssignProgramAdviserInput {
  readonly actorId: string;
  readonly adviserId: string;
  readonly programCode: string;
  readonly termCode: string;
}

export interface AcademicsRepositoryContract {
  readonly listTerms: (filter: {
    archive?: string;
    search: string;
    state: string;
  }) => RepositoryEffect<TermRow[]>;
  readonly listTermsPage: (
    filter: {
      archive?: string;
      search: string;
      state: string;
    },
    page: PageInput
  ) => RepositoryEffect<PageResult<TermRow>>;
  readonly listTermRanges: RepositoryEffect<TermDateRange[]>;
  readonly getTerm: (id: string) => RepositoryEffect<TermDetail | null>;
  readonly findActiveTerm: RepositoryEffect<TermDetail | null>;
  readonly createTerm: (
    input: CreateTermInput & { actorId: string; actorRole: string }
  ) => RepositoryEffect<AuditOutcome<TermDetail>>;
  readonly setTermState: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    note: string;
    state: string;
  }) => Effect.Effect<AuditOutcome<TermDetail>, AcademicsError | CohortError>;
  readonly updateTerm: (
    input: UpdateTermInput & {
      actorId: string;
      actorRole: string;
      id: string;
    }
  ) => RepositoryEffect<AuditOutcome<TermDetail>>;
  readonly archiveTerm: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<TermDetail>>;
  readonly restoreTerm: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<TermDetail>>;
  readonly listSections: (filter: {
    archive?: string;
    programCode: string;
    search: string;
    termCode: string;
  }) => RepositoryEffect<SectionRow[]>;
  readonly listSectionsPage: (
    filter: {
      archive?: string;
      programCode: string;
      search: string;
      termCode: string;
    },
    page: PageInput
  ) => RepositoryEffect<PageResult<SectionRow>>;
  readonly getSection: (id: string) => RepositoryEffect<SectionDetail | null>;
  readonly createSection: (
    input: CreateSectionInput & { actorId: string }
  ) => RepositoryEffect<AuditOutcome<SectionDetail>>;
  readonly updateSection: (input: {
    actorId: string;
    actorRole: string;
    code: string;
    id: string;
  }) => RepositoryEffect<AuditOutcome<SectionDetail>>;
  readonly archiveSection: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<SectionDetail>>;
  readonly restoreSection: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<SectionDetail>>;
  readonly getSectionCourse: (
    id: string
  ) => RepositoryEffect<SectionCourseDetail | null>;
  readonly listSectionCourses: (filter: {
    search: string;
  }) => RepositoryEffect<SectionCourseListRow[]>;
  readonly listSectionCoursesPage: (
    filter: { search: string },
    page: PageInput
  ) => RepositoryEffect<PageResult<SectionCourseListRow>>;
  readonly createSectionCourse: (
    input: CreateSectionCourseInput & { actorId: string }
  ) => RepositoryEffect<AuditOutcome<SectionCourseDetail>>;
  readonly assignProgramAdviser: (
    input: AssignProgramAdviserInput
  ) => RepositoryEffect<AuditOutcome<SectionCourseDetail>>;
  readonly operationalRows: (
    term: string,
    kind: "enrollments" | "assignments"
  ) => RepositoryEffect<string[][]>;
  readonly operationalRowsPage: (
    term: string,
    kind: "enrollments" | "assignments",
    search: string,
    page: PageInput
  ) => RepositoryEffect<PageResult<string[][]>>;
  readonly listProgramAdvisers: RepositoryEffect<ProgramAdviserAssignment[]>;
  readonly adviserScopeFor: (
    adviserId: string
  ) => RepositoryEffect<AdviserScopeKey[]>;
  readonly studentAcademicScopeFor: (
    studentId: string
  ) => RepositoryEffect<StudentAcademicScopeKey[]>;
  readonly assignSectionCourse: (input: {
    actorId: string;
    profileId: string;
    sectionCourseId: string;
    sectionId?: string | undefined;
  }) => RepositoryEffect<AuditOutcome<StudentEnrollment>>;
  readonly reassignAdviser: (input: {
    actorId: string;
    adviserId: string;
    id: string;
    reason: string;
  }) => RepositoryEffect<AuditOutcome<SectionCourseDetail>>;
  readonly archiveSectionCourse: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<SectionCourseDetail>>;
  readonly restoreSectionCourse: (
    input: ArchiveInput
  ) => RepositoryEffect<AuditOutcome<SectionCourseDetail>>;
  readonly auditFor: (
    targetType: string,
    targetId: string
  ) => RepositoryEffect<AuditRow[]>;
  readonly listPrograms: RepositoryEffect<ProgramRow[]>;
  readonly setProgramHoursTarget: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    minutes: number;
  }) => RepositoryEffect<AuditOutcome<ProgramRow>>;
  readonly setProgramOjtStart: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    ojtStartYear: number;
  }) => RepositoryEffect<AuditOutcome<ProgramRow>>;
  readonly listCourses: RepositoryEffect<CourseRow[]>;
  readonly updateCourseHours: (input: {
    actorId: string;
    actorRole: string;
    hours: number;
    id: string;
  }) => RepositoryEffect<AuditOutcome<CourseRow>>;
  readonly readSchoolCalendar: RepositoryEffect<SchoolCalendar>;
  readonly listAdvisers: RepositoryEffect<AdviserOption[]>;
}

export class AcademicsRepository extends Context.Service<
  AcademicsRepository,
  AcademicsRepositoryContract
>()("catalyst-v2/academics/AcademicsRepository") {}
