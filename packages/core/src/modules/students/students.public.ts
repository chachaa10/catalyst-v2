import type { StudentsRepository as StudentsRepositoryKey } from "./application/ports/students-repository";

export type StudentsRepositoryPort = typeof StudentsRepositoryKey.Service;

export { createStudentAccounts } from "./application/student-accounts";

export { completeStudentOnboarding } from "./application/profile-completion";

export { createAccountCorrection } from "./application/profile-corrections";

export {
  openProfilePhoto,
  removeProfilePhoto,
  saveProfilePhoto,
  validateProfilePhotoUpload,
} from "./application/profile-photo";

export { readStudentProfile } from "./application/profile-read";

export { saveStudentPersonal } from "./application/profile-personal";

export { saveStudentSkills } from "./application/profile-skills";

export type { Actor } from "@core/shared/actor";

export { ProfileValidationError } from "./domain/profile";

export { studentEnrollmentRuleError } from "./application/errors/enrollment-rule";

export type { StudentEnrollmentRuleError } from "./application/errors/enrollment-rule";

export {
  StudentConflictError,
  StudentDatabaseError,
  StudentForbiddenError,
  StudentNotFoundError,
  StudentValidationError,
  isStudentError,
  studentConflictError,
  studentDatabaseError,
  studentErrorFromIdentity,
  studentForbiddenError,
  studentNotFoundError,
  studentValidationError,
} from "./application/student-errors";

export type {
  StudentConflictReason,
  StudentDatabaseReason,
  StudentError,
  StudentForbiddenReason,
  StudentNotFoundReason,
  StudentValidationReason,
} from "./application/student-errors";

export type { ProfileFieldErrorReason } from "./domain/profile";

export type { CorrectionEmailVerification } from "./domain/correction-email";

export {
  correctionEmailIdentifierFor,
  correctionEmailIdentifierPrefix,
  correctionEmailTokenTtlMs,
  createCorrectionEmailVerification,
  isCorrectionEmailToken,
  parseStudentEmailChangeVerification,
  studentEmailChangeVerificationPrefix,
  studentEmailChangeVerificationValue,
} from "./domain/correction-email";

export type { StudentEmailChangeVerification } from "./domain/correction-email";

export type {
  AccountCorrectionRow,
  CorrectionCurrentValues,
  CorrectionDraftValues,
  CorrectionStatus,
  OnboardingStep,
  OnboardingSummary,
  ProfileChange,
  ProfileProtectedField,
  ProfileReadiness,
  ProfileResumeLink,
  ProfileSkillOption,
  ReadinessItem,
  StudentProfileEnrollment,
  StudentProfilePlacement,
  StudentProfileSnapshot,
  StudentProfileView,
} from "./domain/profile";

export {
  buildCorrectionRequest,
  buildProfileView,
  correctionCurrentValues,
  correctionStatuses,
  maxProfilePhotoDefaultBytes,
  onboardingSteps,
  onboardingSummaryOf,
  profilePhotoPath,
  profilePhotoPrefix,
  profilePhotoTypes,
  profileProtectedFields,
  selectedSkillLabels,
} from "./domain/profile";

export {
  onboardingPersonalSchema,
  profileCorrectionSchema,
  profilePersonalSchema,
  profileSkillsSchema,
} from "./profile-contract";

export type {
  OnboardingPersonalPayload,
  ProfileCorrectionPayload,
  ProfilePersonalPayload,
  ProfileSkillsPayload,
} from "./profile-contract";

export {
  importStudents,
  previewStudentImport,
} from "./application/student-import";

export {
  getStudent,
  listStudentOptions,
  listStudents,
  listStudentsPage,
  saveStudent,
} from "./application/student-records";

export type { SaveStudentInput } from "./application/student-records";

export { StudentsRepository } from "./application/ports/students-repository";

export type {
  AccountState,
  CsvParseResult,
  CsvRecord,
  EnrollmentStatus,
  ImportClassificationCounts,
  ImportCommitRow,
  ImportPreview,
  ImportResult,
  ImportRowClassification,
  ImportRowResult,
  ImportRowStatus,
  ImportSaveRow,
  NewStudentAccount,
  PlacementState,
  ProgramOption,
  SaveStudentRecord,
  SectionCourseOption,
  StudentEmailVerificationRecord,
  StudentIdentityCorrection,
  StudentAccountBatch,
  StudentAccountCandidate,
  StudentAccountCreated,
  StudentAccountSkipped,
  StudentDetail,
  StudentIdentityChange,
  StudentIdentityCorrectionField,
  StudentListInput,
  StudentOptions,
  StudentPage,
  StudentRow,
} from "./domain/students";

export {
  csvColumns,
  emailPattern,
  importStatuses,
  maxCsvBytes,
  parseStudentCsv,
  splitSectionCourse,
  studentIdPattern,
  studentYearLevels,
} from "./domain/students";

export type {
  ImportFormat,
  ImportTemplate,
  ParsedImportResult,
  ParsedSectionValue,
} from "./domain/student-import-file";

export {
  buildStudentImportXlsx,
  importDigest,
  parseSectionValue,
  parseStudentImport,
  studentImportTemplate,
} from "./domain/student-import-file";

export type { StudentImportRequest } from "./application/student-import";

export {
  importCsvSchema,
  previewRowSchema,
  studentFormSchema,
} from "./students.contract";

export type {
  ImportCsvPayload,
  PreviewRow,
  StudentFormPayload,
} from "./students.contract";

export {
  missingGraduationDates,
  verifyGraduationDate,
} from "./application/graduation";
