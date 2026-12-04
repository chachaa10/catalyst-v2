import type { Context } from "effect";

import type { StudentsRepository as StudentsRepositoryKey } from "./application/ports/students-repository";

export type StudentsRepositoryPort =
  typeof StudentsRepositoryKey extends Context.Key<
    infer _Identifier,
    infer Service
  >
    ? Service
    : never;

export { createStudentAccounts } from "./application/student-accounts";

export {
  listDataRequests,
  requestDataSubject,
} from "./application/data-requests";

export {
  importStudents,
  previewStudentImport,
} from "./application/student-import";

export {
  getStudent,
  listStudentOptions,
  listStudents,
  saveStudent,
} from "./application/student-records";

export type { SaveStudentInput } from "./application/student-records";

export { StudentsRepository } from "./application/ports/students-repository";

export type { CreateDataRequestInput } from "./application/ports/students-repository";

export type {
  AccountState,
  CsvParseResult,
  CsvRecord,
  DataRequestRow,
  DataRequestType,
  ImportPreview,
  ImportResult,
  ImportRowResult,
  ImportRowStatus,
  ImportSaveRow,
  NewStudentAccount,
  PlacementState,
  ProgramOption,
  SaveStudentRecord,
  SectionCourseOption,
  StudentAccountBatch,
  StudentAccountCandidate,
  StudentAccountCreated,
  StudentAccountSkipped,
  StudentDetail,
  StudentOptions,
  StudentRow,
} from "./domain/students";

export {
  csvColumns,
  dataRequestTypes,
  emailPattern,
  maxCsvBytes,
  parseStudentCsv,
  splitSectionCourse,
  studentFieldNames,
  studentIdPattern,
  studentYearLevels,
} from "./domain/students";

export {
  dataRequestSchema,
  importCsvSchema,
  previewRowSchema,
  studentFormSchema,
} from "./students.contract";

export type {
  DataRequestPayload,
  ImportCsvPayload,
  PreviewRow,
  StudentFormPayload,
} from "./students.contract";
