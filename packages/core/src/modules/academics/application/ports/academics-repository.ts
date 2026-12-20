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
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

import type { AcademicsError } from "@core/modules/academics/application/academics-errors";

type RepositoryEffect<A> = Effect.Effect<A, AcademicsError, TransactionService>;

export interface AcademicsRepositoryContract {
  readonly listTerms: (filter: {
    archive?: string;
    search: string;
    state: string;
  }) => RepositoryEffect<TermRow[]>;
  readonly listTermRanges: RepositoryEffect<TermDateRange[]>;
  readonly getTerm: (id: string) => RepositoryEffect<TermDetail | null>;
  readonly findActiveTerm: RepositoryEffect<TermDetail | null>;
  readonly createTerm: (
    input: CreateTermInput & { actorId: string; actorRole: string }
  ) => RepositoryEffect<TermDetail>;
  readonly setTermState: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    note: string;
    state: string;
  }) => RepositoryEffect<TermDetail>;
  readonly updateTerm: (
    input: UpdateTermInput & {
      actorId: string;
      actorRole: string;
      id: string;
    }
  ) => RepositoryEffect<TermDetail>;
  readonly archiveTerm: (input: ArchiveInput) => RepositoryEffect<TermDetail>;
  readonly restoreTerm: (input: ArchiveInput) => RepositoryEffect<TermDetail>;
  readonly listSections: (filter: {
    archive?: string;
    programCode: string;
    search: string;
    termCode: string;
  }) => RepositoryEffect<SectionRow[]>;
  readonly getSection: (id: string) => RepositoryEffect<SectionDetail | null>;
  readonly createSection: (
    input: CreateSectionInput & { actorId: string }
  ) => RepositoryEffect<SectionDetail>;
  readonly updateSection: (input: {
    actorId: string;
    actorRole: string;
    code: string;
    id: string;
  }) => RepositoryEffect<SectionDetail>;
  readonly archiveSection: (
    input: ArchiveInput
  ) => RepositoryEffect<SectionDetail>;
  readonly restoreSection: (
    input: ArchiveInput
  ) => RepositoryEffect<SectionDetail>;
  readonly getSectionCourse: (
    id: string
  ) => RepositoryEffect<SectionCourseDetail | null>;
  readonly listSectionCourses: (filter: {
    search: string;
  }) => RepositoryEffect<SectionCourseListRow[]>;
  readonly createSectionCourse: (
    input: CreateSectionCourseInput & { actorId: string }
  ) => RepositoryEffect<SectionCourseDetail>;
  readonly assignSectionCourse: (input: {
    actorId: string;
    profileId: string;
    sectionCourseId: string;
  }) => RepositoryEffect<StudentEnrollment>;
  readonly reassignAdviser: (input: {
    actorId: string;
    adviserId: string;
    id: string;
    reason: string;
  }) => RepositoryEffect<SectionCourseDetail>;
  readonly archiveSectionCourse: (
    input: ArchiveInput
  ) => RepositoryEffect<SectionCourseDetail>;
  readonly restoreSectionCourse: (
    input: ArchiveInput
  ) => RepositoryEffect<SectionCourseDetail>;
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
  }) => RepositoryEffect<ProgramRow>;
  readonly setProgramOjtStart: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    ojtStartYear: number;
  }) => RepositoryEffect<ProgramRow>;
  readonly listCourses: RepositoryEffect<CourseRow[]>;
  readonly updateCourseHours: (input: {
    actorId: string;
    actorRole: string;
    hours: number;
    id: string;
  }) => RepositoryEffect<CourseRow>;
  readonly readSchoolCalendar: RepositoryEffect<SchoolCalendar>;
  readonly listAdvisers: RepositoryEffect<AdviserOption[]>;
}

export class AcademicsRepository extends Context.Service<
  AcademicsRepository,
  AcademicsRepositoryContract
>()("catalyst-v2/academics/AcademicsRepository") {}
