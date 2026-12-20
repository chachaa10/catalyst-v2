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
  ) => Effect.Effect<StudentRow[], StudentError>;
  readonly getStudent: (
    id: string,
    viewer: StudentViewer
  ) => Effect.Effect<StudentDetail | null, StudentError>;
  readonly listOptions: Effect.Effect<StudentOptions, StudentError>;
  readonly findProgram: (
    code: string
  ) => Effect.Effect<ProgramOption | null, StudentError>;
  readonly findSectionCourse: (
    input: FindSectionCourseInput
  ) => Effect.Effect<SectionCourseOption | null, StudentError>;
  readonly findActiveStudent: (
    studentId: string
  ) => Effect.Effect<
    { id: string; userId: string | null } | null,
    StudentError
  >;
  readonly findStudentByEmail: (
    email: string
  ) => Effect.Effect<{ id: string } | null, StudentError>;
  readonly countLivePlacements: (
    profileId: string
  ) => Effect.Effect<number, StudentError>;
  readonly saveStudent: (
    record: SaveStudentRecord
  ) => Effect.Effect<{ id: string }, StudentError>;
  readonly saveImportRows: (
    input: SaveImportInput
  ) => Effect.Effect<void, StudentError>;
  readonly selectAccountCandidates: (
    profileIds: string[]
  ) => Effect.Effect<StudentAccountCandidate[], StudentError>;
  readonly createAccounts: (
    input: NewStudentAccounts
  ) => Effect.Effect<{ profileId: string; userId: string }[], StudentError>;
  readonly findProfileByUser: (
    userId: string
  ) => Effect.Effect<{ id: string } | null, StudentError>;
  readonly listDataRequests: (
    profileId: string
  ) => Effect.Effect<DataRequestRow[], StudentError>;
  readonly createDataRequest: (
    input: CreateDataRequestInput
  ) => Effect.Effect<DataRequestRow, StudentError>;
  readonly readProfileSnapshot: (
    actorId: string
  ) => Effect.Effect<StudentProfileSnapshot | null, StudentError>;
  readonly readImageMaxBytes: Effect.Effect<number, StudentError>;
  readonly saveStudentPersonal: (
    input: SaveStudentPersonalInput
  ) => Effect.Effect<SaveStudentPersonalResult, StudentError>;
  readonly saveStudentSkills: (
    input: SaveStudentSkillsInput
  ) => Effect.Effect<SaveStudentSkillsResult, StudentError>;
  readonly createAccountCorrection: (
    input: CreateAccountCorrectionInput
  ) => Effect.Effect<AccountCorrectionRow, StudentError>;
  readonly saveProfilePhoto: (
    input: SaveProfilePhotoInput
  ) => Effect.Effect<SaveProfilePhotoResult, StudentError>;
  readonly removeProfilePhoto: (
    actorId: string
  ) => Effect.Effect<RemoveProfilePhotoResult, StudentError>;
  readonly openProfilePhoto: (input: {
    actorId: string;
    fileSlug: string;
  }) => Effect.Effect<ProfilePhotoGrant | null, StudentError>;
}

export class StudentsRepository extends Context.Service<
  StudentsRepository,
  StudentsRepositoryPort
>()("catalyst-v2/students/StudentsRepository") {}
