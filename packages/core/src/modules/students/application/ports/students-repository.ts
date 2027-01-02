import type { AuditInput } from "@core/modules/audit/audit.public";
import type { StudentError } from "@core/modules/students/application/student-errors";
import type {
  AccountCorrectionRow,
  ProfileChange,
  StudentProfileSnapshot,
} from "@core/modules/students/domain/profile";
import type {
  EnrollmentStatus,
  ImportCommitRow,
  ImportSaveRow,
  NewStudentAccount,
  ProgramOption,
  SaveStudentRecord,
  SectionCourseOption,
  StudentAccountCandidate,
  StudentDetail,
  StudentListInput,
  StudentOptions,
  StudentPage,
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

interface SaveImportBatchInput {
  actorId: string;
  actorRole: string;
  releaseAt: Date | null;
  rows: ImportCommitRow[];
}

export interface TermRef {
  readonly code: string;
  readonly slug: string;
}

export interface ActiveStudentRef {
  readonly email: string;
  readonly firstName: string;
  readonly id: string;
  readonly surname: string;
  readonly userId: string | null;
}

export interface SectionForTerm {
  readonly generatedName: string;
  readonly id: string;
  readonly programId: string;
  readonly sectionIdentifier: string;
  readonly termId: string;
  readonly yearLevel: number;
}

export interface ImportProgramLookup {
  readonly code: string;
  readonly program: ProgramOption;
}

export interface ImportActiveStudentLookup {
  readonly student: ActiveStudentRef;
  readonly studentId: string;
}

export interface ImportEmailOwnerLookup {
  readonly email: string;
  readonly id: string;
}

export interface SectionForTermLookup {
  readonly programSlug: string;
  readonly sectionName: string;
  readonly termSlug: string;
  readonly yearLevel: number;
}

export interface EnrollmentInTermLookup {
  readonly profileId: string;
  readonly status: EnrollmentStatus;
}

export interface GraduationEligibilityInput {
  readonly profileId: string | null;
  readonly programId: string;
  readonly termId: string;
}

export interface ImportBatchOutcome extends AuditEvents {
  readonly activationJobs: number;
  readonly sectionsCreated: string[];
}

interface NewStudentAccounts {
  accounts: NewStudentAccount[];
  actorId: string;
  actorRole: string;
}

export interface AuditEvents {
  readonly auditEvents: readonly AuditInput[];
}

export interface StudentAccountRef {
  profileId: string;
  userId: string;
}

export interface CreateAccountsOutcome extends AuditEvents {
  readonly accounts: readonly StudentAccountRef[];
}

export interface SaveStudentPersonalInput {
  birthday?: string | undefined;
  sex?: string | undefined;
  actorId: string;
  actorRole: string;
  address: string | null;
  bio: string | null | undefined;
  phoneNumber: string;
  postalCode: string | null;
}

export interface SaveStudentPersonalResult extends AuditEvents {
  changes: ProfileChange[];
}

export interface SaveStudentSkillsInput {
  actorId: string;
  actorRole: string;
  preferredLocations: string | null | undefined;
  skillSlugs: string[];
}

export interface SaveStudentSkillsResult extends AuditEvents {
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

export interface SaveProfilePhotoResult extends AuditEvents {
  fileName: string;
  fileSlug: string;
  previousFileName: string | null;
}

export interface RemoveProfilePhotoResult extends AuditEvents {
  hadPhoto: boolean;
  previousFileName: string | null;
}

export interface ProfilePhotoGrant {
  fileName: string;
  mimeType: string;
  storageKey: string;
}

export interface StudentsRepositoryPort {
  readonly missingDates: Effect.Effect<
    {
      slug: string;
      student: { name: string; email: string };
      term: { name: string };
    }[],
    StudentError
  >;
  readonly verifyDate: (
    slug: string,
    date: Date
  ) => Effect.Effect<string | null, StudentError>;
  readonly listStudents: (
    viewer: StudentViewer
  ) => Effect.Effect<StudentRow[], StudentError>;
  readonly listStudentsPage: (
    viewer: StudentViewer,
    input: StudentListInput
  ) => Effect.Effect<StudentPage, StudentError>;
  readonly getStudent: (
    id: string,
    viewer: StudentViewer
  ) => Effect.Effect<StudentDetail | null, StudentError>;
  readonly listOptions: Effect.Effect<StudentOptions, StudentError>;
  readonly findProgram: (
    code: string
  ) => Effect.Effect<ProgramOption | null, StudentError>;
  readonly findPrograms: (
    codes: readonly string[]
  ) => Effect.Effect<ImportProgramLookup[], StudentError>;
  readonly findSectionCourse: (
    input: FindSectionCourseInput
  ) => Effect.Effect<SectionCourseOption | null, StudentError>;
  readonly findTerm: (
    code: string
  ) => Effect.Effect<TermRef | null, StudentError>;
  readonly findSectionForTerm: (input: {
    programSlug: string;
    sectionName: string;
    termSlug: string;
    yearLevel: number;
  }) => Effect.Effect<SectionForTerm | null, StudentError>;
  readonly findSectionsForTermBatch: (
    inputs: readonly SectionForTermLookup[]
  ) => Effect.Effect<(SectionForTerm | null)[], StudentError>;
  readonly canGraduate: (input: {
    profileId: string | null;
    programId: string;
    termId: string;
  }) => Effect.Effect<boolean, StudentError>;
  readonly canGraduateBatch: (
    inputs: readonly GraduationEligibilityInput[]
  ) => Effect.Effect<boolean[], StudentError>;
  readonly findEnrollmentInTerm: (input: {
    profileId: string;
    termSlug: string;
  }) => Effect.Effect<{ status: EnrollmentStatus } | null, StudentError>;
  readonly findEnrollmentsInTermBatch: (input: {
    profileIds: readonly string[];
    termSlug: string;
  }) => Effect.Effect<EnrollmentInTermLookup[], StudentError>;
  readonly findActiveStudent: (
    studentId: string
  ) => Effect.Effect<ActiveStudentRef | null, StudentError>;
  readonly findActiveStudents: (
    studentIds: readonly string[]
  ) => Effect.Effect<ImportActiveStudentLookup[], StudentError>;
  readonly findStudentByEmail: (
    email: string
  ) => Effect.Effect<{ id: string } | null, StudentError>;
  readonly findStudentsByEmails: (
    emails: readonly string[]
  ) => Effect.Effect<ImportEmailOwnerLookup[], StudentError>;
  readonly countLivePlacements: (
    profileId: string
  ) => Effect.Effect<number, StudentError>;
  readonly saveStudent: (
    record: SaveStudentRecord
  ) => Effect.Effect<{ id: string } & AuditEvents, StudentError>;
  readonly saveImportRows: (
    input: SaveImportInput
  ) => Effect.Effect<readonly AuditInput[], StudentError>;
  readonly saveImportBatch: (
    input: SaveImportBatchInput
  ) => Effect.Effect<ImportBatchOutcome, StudentError>;
  readonly selectAccountCandidates: (
    profileIds: string[]
  ) => Effect.Effect<StudentAccountCandidate[], StudentError>;
  readonly createAccounts: (
    input: NewStudentAccounts
  ) => Effect.Effect<CreateAccountsOutcome, StudentError>;
  readonly findProfileByUser: (
    userId: string
  ) => Effect.Effect<{ id: string } | null, StudentError>;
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
  ) => Effect.Effect<
    { correction: AccountCorrectionRow } & AuditEvents,
    StudentError
  >;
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
