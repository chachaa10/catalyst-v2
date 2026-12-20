import type { StudentError } from "@core/modules/students/application/student-errors";
import type {
  AccountCorrectionRow,
  ProfileChange,
  StudentProfileSnapshot,
} from "@core/modules/students/domain/profile";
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
} from "@core/modules/students/domain/students";
import type { TransactionService } from "@core/shared/transaction";
import { Context } from "effect";
import type { Effect } from "effect";

export interface StudentViewer {
  readonly companyId: string | null;
  readonly role: string;
  readonly userId: string;
}

interface FindSectionCourseInput {
  courseCode: string;
  programId: string;
  sectionCode: string;
}

interface SaveImportInput {
  actorId: string;
  actorRole: string;
  rows: ImportSaveRow[];
}

interface NewStudentAccounts {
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

export interface SaveStudentPersonalInput {
  actorId: string;
  actorRole: string;
  address: string | null;
  bio: string | null | undefined;
  phoneNumber: string;
  postalCode: string | null;
}

export interface SaveStudentPersonalResult {
  changes: ProfileChange[];
}

export interface SaveStudentSkillsInput {
  actorId: string;
  actorRole: string;
  preferredLocations: string | null | undefined;
  skillSlugs: string[];
}

export interface SaveStudentSkillsResult {
  added: string[];
  changes: ProfileChange[];
  preferredLocations: string | null | undefined;
  removed: string[];
  selectedCount: number;
}

export interface CreateAccountCorrectionInput {
  actorId: string;
  actorRole: string;
  previousValues: Record<string, string>;
  proposedChanges: Record<string, string>;
  reason: string;
  recordVersion: number;
}

export interface SaveProfilePhotoInput {
  actorId: string;
  actorRole: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface SaveProfilePhotoResult {
  fileName: string;
  fileSlug: string;
  previousFileName: string | null;
}

export interface RemoveProfilePhotoResult {
  hadPhoto: boolean;
  previousFileName: string | null;
}

export interface ProfilePhotoGrant {
  fileName: string;
  mimeType: string;
  storageKey: string;
}

export interface StudentsRepositoryPort {
  readonly listStudents: (
    viewer: StudentViewer
  ) => Effect.Effect<StudentRow[], StudentError, TransactionService>;
  readonly getStudent: (
    id: string,
    viewer: StudentViewer
  ) => Effect.Effect<StudentDetail | null, StudentError, TransactionService>;
  readonly listOptions: Effect.Effect<
    StudentOptions,
    StudentError,
    TransactionService
  >;
  readonly findProgram: (
    code: string
  ) => Effect.Effect<ProgramOption | null, StudentError, TransactionService>;
  readonly findSectionCourse: (
    input: FindSectionCourseInput
  ) => Effect.Effect<
    SectionCourseOption | null,
    StudentError,
    TransactionService
  >;
  readonly findActiveStudent: (
    studentId: string
  ) => Effect.Effect<
    { id: string; userId: string | null } | null,
    StudentError,
    TransactionService
  >;
  readonly findStudentByEmail: (
    email: string
  ) => Effect.Effect<{ id: string } | null, StudentError, TransactionService>;
  readonly countLivePlacements: (
    profileId: string
  ) => Effect.Effect<number, StudentError, TransactionService>;
  readonly saveStudent: (
    record: SaveStudentRecord
  ) => Effect.Effect<{ id: string }, StudentError, TransactionService>;
  readonly saveImportRows: (
    input: SaveImportInput
  ) => Effect.Effect<void, StudentError, TransactionService>;
  readonly selectAccountCandidates: (
    profileIds: string[]
  ) => Effect.Effect<
    StudentAccountCandidate[],
    StudentError,
    TransactionService
  >;
  readonly createAccounts: (
    input: NewStudentAccounts
  ) => Effect.Effect<
    { profileId: string; userId: string }[],
    StudentError,
    TransactionService
  >;
  readonly findProfileByUser: (
    userId: string
  ) => Effect.Effect<{ id: string } | null, StudentError, TransactionService>;
  readonly listDataRequests: (
    profileId: string
  ) => Effect.Effect<DataRequestRow[], StudentError, TransactionService>;
  readonly createDataRequest: (
    input: CreateDataRequestInput
  ) => Effect.Effect<DataRequestRow, StudentError, TransactionService>;
  readonly readProfileSnapshot: (
    actorId: string
  ) => Effect.Effect<
    StudentProfileSnapshot | null,
    StudentError,
    TransactionService
  >;
  readonly readImageMaxBytes: Effect.Effect<
    number,
    StudentError,
    TransactionService
  >;
  readonly saveStudentPersonal: (
    input: SaveStudentPersonalInput
  ) => Effect.Effect<
    SaveStudentPersonalResult,
    StudentError,
    TransactionService
  >;
  readonly saveStudentSkills: (
    input: SaveStudentSkillsInput
  ) => Effect.Effect<SaveStudentSkillsResult, StudentError, TransactionService>;
  readonly createAccountCorrection: (
    input: CreateAccountCorrectionInput
  ) => Effect.Effect<AccountCorrectionRow, StudentError, TransactionService>;
  readonly saveProfilePhoto: (
    input: SaveProfilePhotoInput
  ) => Effect.Effect<SaveProfilePhotoResult, StudentError, TransactionService>;
  readonly removeProfilePhoto: (
    actorId: string
  ) => Effect.Effect<
    RemoveProfilePhotoResult,
    StudentError,
    TransactionService
  >;
  readonly openProfilePhoto: (input: {
    actorId: string;
    fileSlug: string;
  }) => Effect.Effect<
    ProfilePhotoGrant | null,
    StudentError,
    TransactionService
  >;
}

export class StudentsRepository extends Context.Service<
  StudentsRepository,
  StudentsRepositoryPort
>()("catalyst-v2/students/StudentsRepository") {}
