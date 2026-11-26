import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  DataRequestRow,
  DataRequestType,
  ImportSaveRow,
  NewStudentAccount,
  ProgramOption,
  SaveStudentRecord,
  SectionCourseOption,
  StudentAccountCandidate,
  StudentDetail,
  StudentOptions,
  StudentRow,
} from "../../domain/students";

export interface FindSectionCourseInput {
  courseCode: string;
  programId: string;
  sectionCode: string;
}

export interface SaveImportInput {
  actorId: string;
  actorRole: string;
  rows: ImportSaveRow[];
}

export interface NewStudentAccounts {
  accounts: NewStudentAccount[];
  actorId: string;
  actorRole: string;
}

export interface CreateDataRequestInput {
  actorId: string;
  actorRole: string;
  details: string;
  profileId: string;
  type: DataRequestType;
}

/**
 * The students module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface StudentsRepositoryShape {
  readonly listStudents: () => Effect.Effect<StudentRow[], AppError>;
  readonly getStudent: (
    id: string
  ) => Effect.Effect<StudentDetail | null, AppError>;
  readonly listOptions: () => Effect.Effect<StudentOptions, AppError>;
  readonly findProgram: (
    code: string
  ) => Effect.Effect<ProgramOption | null, AppError>;
  readonly findSectionCourse: (
    input: FindSectionCourseInput
  ) => Effect.Effect<SectionCourseOption | null, AppError>;
  readonly findActiveStudent: (
    studentId: string
  ) => Effect.Effect<{ id: string; userId: string | null } | null, AppError>;
  readonly findStudentByEmail: (
    email: string
  ) => Effect.Effect<{ id: string } | null, AppError>;
  readonly countLivePlacements: (
    profileId: string
  ) => Effect.Effect<number, AppError>;
  readonly saveStudent: (
    record: SaveStudentRecord
  ) => Effect.Effect<{ id: string }, AppError>;
  readonly saveImportRows: (
    input: SaveImportInput
  ) => Effect.Effect<void, AppError>;
  readonly selectAccountCandidates: (
    profileIds: string[]
  ) => Effect.Effect<StudentAccountCandidate[], AppError>;
  readonly createAccounts: (
    input: NewStudentAccounts
  ) => Effect.Effect<{ profileId: string; userId: string }[], AppError>;
  readonly findProfileByUser: (
    userId: string
  ) => Effect.Effect<{ id: string } | null, AppError>;
  readonly listDataRequests: (
    profileId: string
  ) => Effect.Effect<DataRequestRow[], AppError>;
  readonly createDataRequest: (
    input: CreateDataRequestInput
  ) => Effect.Effect<DataRequestRow, AppError>;
}

export class StudentsRepository extends Context.Service<
  StudentsRepository,
  StudentsRepositoryShape
>()("catalyst-v2/students/StudentsRepository") {}
