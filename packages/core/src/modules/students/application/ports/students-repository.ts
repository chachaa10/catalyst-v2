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
import type { AppError } from "@core/shared/errors";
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
  ) => Effect.Effect<StudentRow[], AppError>;
  readonly getStudent: (
    id: string,
    viewer: StudentViewer
  ) => Effect.Effect<StudentDetail | null, AppError>;
  readonly listOptions: Effect.Effect<StudentOptions, AppError>;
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
  readonly readProfileSnapshot: (
    actorId: string
  ) => Effect.Effect<StudentProfileSnapshot | null, AppError>;
  readonly readImageMaxBytes: Effect.Effect<number, AppError>;
  readonly saveStudentPersonal: (
    input: SaveStudentPersonalInput
  ) => Effect.Effect<SaveStudentPersonalResult, AppError>;
  readonly saveStudentSkills: (
    input: SaveStudentSkillsInput
  ) => Effect.Effect<SaveStudentSkillsResult, AppError>;
  readonly createAccountCorrection: (
    input: CreateAccountCorrectionInput
  ) => Effect.Effect<AccountCorrectionRow, AppError>;
  readonly saveProfilePhoto: (
    input: SaveProfilePhotoInput
  ) => Effect.Effect<SaveProfilePhotoResult, AppError>;
  readonly removeProfilePhoto: (
    actorId: string
  ) => Effect.Effect<RemoveProfilePhotoResult, AppError>;
  readonly openProfilePhoto: (input: {
    actorId: string;
    fileSlug: string;
  }) => Effect.Effect<ProfilePhotoGrant | null, AppError>;
}

export class StudentsRepository extends Context.Service<
  StudentsRepository,
  StudentsRepositoryPort
>()("catalyst-v2/students/StudentsRepository") {}
