export {
  createTermSchema,
  createSectionSchema,
  createSectionCourseSchema,
  assignSectionCourseSchema,
  permissionCatalog,
  savePermissionsSchema,
  setProgramOjtStartSchema,
  setTermStateSchema,
  updateTermSchema,
  updateSectionSchema,
  archiveRecordSchema,
  bulkReassignAdvisersSchema,
  restoreRecordSchema,
  reassignAdviserSchema,
  termStateSchema,
} from "./academics.contract";
export type {
  CreateTermPayload,
  BulkReassignAdvisersPayload,
  CreateSectionPayload,
  CreateSectionCoursePayload,
  AssignSectionCoursePayload,
  SetProgramOjtStartPayload,
  SetTermStatePayload,
  SavePermissionsPayload,
  ReassignAdviserPayload,
  UpdateTermPayload,
  UpdateSectionPayload,
  PermissionResource,
  PermissionAction,
} from "./academics.contract";
export { PROGRAMS, PRACTICUM_COURSES, findProgram } from "./catalog";
export { AcademicsRepository } from "./application/ports/academics-repository";
export type { AcademicsRepositoryShape } from "./application/ports/academics-repository";
export {
  archiveTerm,
  createTerm,
  getActiveTerm,
  getTerm,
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
  createSectionCourse,
  getSectionCourse,
  listAdvisers,
  listSectionCourses,
  reassignAdviser,
  reassignAdvisers,
  restoreSectionCourse,
} from "./application/section-courses";
export { getCatalog } from "./application/catalog";
export { assignSectionCourse } from "./application/enrollment";
export { listPrograms, setProgramOjtStart } from "./application/programs";
export { listAudit } from "./application/audit";
export { listPermissions, savePermissions } from "./application/permissions";
export { normalizeSectionCode, sectionYearLevel } from "./domain/academics";
export type {
  AdviserOption,
  AuditRow,
  PermissionRow,
  ProgramRow,
  RosterEntry,
  SectionCourseDetail,
  SectionCourseListRow,
  SectionCourseRow,
  SectionDetail,
  SectionRow,
  StudentEnrollment,
  TermDetail,
  TermRow,
} from "./domain/academics";
