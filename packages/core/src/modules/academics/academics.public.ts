export {
  createTermSchema,
  createSectionSchema,
  createSectionCourseSchema,
  permissionCatalog,
  savePermissionsSchema,
  setTermStateSchema,
  reassignAdviserSchema,
  termStateSchema,
} from "./academics.contract";
export type {
  CreateTermPayload,
  CreateSectionPayload,
  CreateSectionCoursePayload,
  SetTermStatePayload,
  SavePermissionsPayload,
  ReassignAdviserPayload,
  PermissionResource,
  PermissionAction,
} from "./academics.contract";
export { PROGRAMS, PRACTICUM_COURSES, findProgram } from "./catalog";
export { AcademicsRepository } from "./application/ports/academics-repository";
export type { AcademicsRepositoryShape } from "./application/ports/academics-repository";
export {
  createTerm,
  getActiveTerm,
  getTerm,
  listTerms,
  setTermState,
} from "./application/terms";
export {
  createSection,
  getSection,
  listSections,
} from "./application/sections";
export {
  createSectionCourse,
  getSectionCourse,
  reassignAdviser,
} from "./application/section-courses";
export { getCatalog } from "./application/catalog";
export { listAudit } from "./application/audit";
export { listPermissions, savePermissions } from "./application/permissions";
export type {
  AuditRow,
  PermissionRow,
  RosterEntry,
  SectionCourseDetail,
  SectionCourseRow,
  SectionDetail,
  SectionRow,
  TermDetail,
  TermRow,
} from "./domain/academics";
