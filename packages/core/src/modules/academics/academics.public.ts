export {
  AcademicsConflictError,
  AcademicsDatabaseError,
  AcademicsForbiddenError,
  AcademicsNotFoundError,
  AcademicsValidationError,
  academicsConflictError,
  academicsDatabaseError,
  academicsErrorFromIdentity,
  academicsForbiddenError,
  academicsNotFoundError,
  academicsValidationError,
  isAcademicsError,
} from "./application/academics-errors";

export type {
  AcademicsConflictReason,
  AcademicsDatabaseReason,
  AcademicsError,
  AcademicsForbiddenReason,
  AcademicsNotFoundReason,
  AcademicsValidationReason,
} from "./application/academics-errors";

export {
  createTermSchema,
  createSectionSchema,
  createSectionCourseSchema,
  assignProgramAdviserSchema,
  assignSectionCourseSchema,
  setProgramHoursTargetSchema,
  setProgramOjtStartSchema,
  setTermStateSchema,
  updateTermSchema,
  updateSectionSchema,
  archiveRecordSchema,
  bulkReassignAdvisersSchema,
  restoreRecordSchema,
  reassignAdviserSchema,
  termStateSchema,
  updateCourseHoursSchema,
} from "./academics.contract";

export type {
  CreateTermPayload,
  BulkReassignAdvisersPayload,
  CreateSectionPayload,
  CreateSectionCoursePayload,
  AssignProgramAdviserPayload,
  AssignSectionCoursePayload,
  SetProgramHoursTargetPayload,
  SetProgramOjtStartPayload,
  SetTermStatePayload,
  ReassignAdviserPayload,
  UpdateTermPayload,
  UpdateSectionPayload,
  UpdateCourseHoursPayload,
} from "./academics.contract";

export { PROGRAMS, PRACTICUM_COURSES, findProgram } from "./catalog";

export { AcademicsRepository } from "./application/ports/academics-repository";

export {
  archiveTerm,
  createTerm,
  getActiveTerm,
  getTerm,
  listTermRanges,
  listTerms,
  restoreTerm,
  setTermState,
  updateTerm,
} from "./application/terms";

export {
  archiveSection,
  createSection,
  getSection,
  listSections,
  restoreSection,
  updateSection,
} from "./application/sections";

export {
  archiveSectionCourse,
  assignProgramAdviser,
  createSectionCourse,
  getSectionCourse,
  handoffProgramAdviser,
  listAdvisers,
  listProgramAdvisers,
  listSectionCourses,
  reassignAdviser,
  reassignAdvisers,
  restoreSectionCourse,
} from "./application/section-courses";

export { getCatalog } from "./application/catalog";

export { assignSectionCourse } from "./application/enrollment";

export {
  listPrograms,
  setProgramHoursTarget,
  setProgramOjtStart,
} from "./application/programs";

export { listAudit } from "./application/audit";

export { listCourses, updateCourseHours } from "./application/courses";

export { countSchoolDays } from "./application/school-days";

export {
  normalizeSectionCode,
  overlapsAnyTerm,
  sectionCodeFor,
  sectionYearLevel,
  termIdentityFor,
  termOverlapMessage,
  termRangeTooShort,
  termRangeTooShortMessage,
  termsOverlap,
} from "./domain/academics";

export {
  isSchoolDay,
  schoolDayCount,
  schoolDayKey,
} from "./domain/school-days";

export type { SchoolCalendar, SchoolTermRange } from "./domain/school-days";

export type {
  AdviserScopeKey,
  AssignProgramAdviserInput,
  ProgramAdviserAssignment,
} from "./application/ports/academics-repository";

export type {
  AdviserOption,
  AuditRow,
  CourseRow,
  PermissionRow,
  ProgramRow,
  RosterEntry,
  SectionCourseDetail,
  SectionCourseListRow,
  SectionCourseRow,
  SectionDetail,
  SectionRow,
  StudentEnrollment,
  TermDateRange,
  TermDetail,
  TermRow,
  TermSemester,
} from "./domain/academics";
