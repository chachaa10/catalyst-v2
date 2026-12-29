import type { AuditInput } from "@core/modules/audit/audit.public";
import type { ClearanceEvidenceKind } from "@core/modules/placements/placements.public";
import type { RequirementsError } from "@core/modules/requirements/application/requirements-errors";
import type {
  RequirementSubmissionMode,
  RequirementTemplateFileFact,
  RequirementUploadFileFact,
  StudentRequirementsFacts,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

type RepositoryEffect<A> = Effect.Effect<A, RequirementsError>;

export interface DiscardUploadRecordInput {
  actorId: string;
  fileSlug: string;
  requirementSlug: string;
}

export interface DiscardUploadRecordResult {
  removed: boolean;
}

export interface SaveRequirementDraftRecordInput {
  actorId: string;
  actorRole: string;
  fileSlug: string;
  notes: string | null;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface SaveRequirementDraftRecordResult {
  auditEvents: readonly AuditInput[];
  fileName: string;
  requirementTemplateId: string | null;
  submissionSlug: string;
  templateVersionNo: number | null;
  versionNo: number;
}

export interface SubmitRequirementRecordInput {
  actorId: string;
  actorRole: string;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface SubmitRequirementRecordResult {
  auditEvents: readonly AuditInput[];
  fileName: string;
  requirementTemplateId: string | null;
  submissionSlug: string;
  templateVersionNo: number | null;
  versionNo: number;
}

export interface SubmitRequirementFolderRecordInput {
  actorId: string;
  actorRole: string;
  items: readonly {
    label: string;
    requirementSlug: string;
  }[];
  now: Date;
  placementSlug: string;
}

export interface SubmitRequirementFolderRecordResult {
  auditEvents: readonly AuditInput[];
  submitted: {
    label: string;
    requirementSlug: string;
    versionNo: number;
  }[];
}

export interface RemoveRequirementDraftRecordInput {
  actorId: string;
  actorRole: string;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface RemoveRequirementDraftRecordResult {
  auditEvents: readonly AuditInput[];
  fileName: string;
  mode: "submission" | "version";
  requirementSlug: string;
}

export const folderDraftRoutes = ["portal", "outside"] as const;

export type FolderDraftRoute = (typeof folderDraftRoutes)[number];

export interface FolderDraftFileRow {
  documentId: string;
  fileName: string;
  kind: ClearanceEvidenceKind;
  sizeBytes: number;
}

export interface FolderDraftRow {
  files: FolderDraftFileRow[];
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  route: FolderDraftRoute | null;
  savedAt: string;
}

export interface UpdateRequirementModeInput {
  actorId: string;
  actorRole: string;
  mode: RequirementSubmissionMode;
  now: Date;
  requirementSlug: string;
}

export interface UpdateRequirementModeResult {
  auditEvents: readonly AuditInput[];
  mode: RequirementSubmissionMode;
  requirementSlug: string;
}

export interface RecordPhysicalReceiptInput {
  actorId: string;
  actorRole: string;
  note: string | null;
  now: Date;
  placementSlug: string;
  requirementSlug: string;
}

export interface RecordPhysicalReceiptResult {
  auditEvents: readonly AuditInput[];
  physicalReceivedAt: string;
  placementSlug: string;
  requirementName: string;
  status: string;
  studentEmail: string;
  studentId: string;
  submissionSlug: string;
}

export interface ReviewRequirementInput {
  actorId: string;
  actorRole: string;
  decision: "approve" | "return";
  now: Date;
  placementSlug: string;
  reason: string;
  requirementSlug: string;
}

export interface ReviewRequirementResult {
  auditEvents: readonly AuditInput[];
  placementSlug: string;
  requirementName: string;
  status: string;
  studentEmail: string;
  studentId: string;
  submissionSlug: string;
}

export interface InitialRequirementsClearanceInput {
  readonly includeFinal?: boolean;
  readonly placementId: string;
  readonly programId: string;
  readonly sectionId: string | null;
  readonly studentId: string;
  readonly termId: string | null;
  readonly yearLevel: number | null;
}

export interface AdviserRequirementsContext {
  readonly placement: {
    readonly companyName: string;
    readonly placementSlug: string;
    readonly status: string;
    readonly studentName: string;
  };
  readonly facts: StudentRequirementsFacts;
}

export interface FolderDraftFiles {
  companyAcceptance: string | null;
  memorandum: string | null;
  statementOfCoResponsibility: string | null;
}

export interface FolderClearanceState {
  latestDecision: "cleared" | "in_review" | "returned" | null;
  status: "pending" | "cleared";
  submittedAt: string | null;
}

export interface RequirementsRepositoryContract {
  readonly deleteFolderDraft: (input: {
    actorId: string;
  }) => RepositoryEffect<{ removed: boolean }>;
  readonly discardUpload: (
    input: DiscardUploadRecordInput
  ) => RepositoryEffect<DiscardUploadRecordResult>;
  readonly findRequirementTemplate: (input: {
    requirementSlug: string;
    versionNo: number;
  }) => RepositoryEffect<RequirementTemplateFileFact | null>;
  readonly readAdviserRequirements: (input: {
    actorId: string;
    placementSlug: string;
  }) => RepositoryEffect<AdviserRequirementsContext | null>;
  readonly readInitialRequirementsClearance: (
    input: readonly InitialRequirementsClearanceInput[]
  ) => RepositoryEffect<readonly boolean[]>;
  readonly readFolderClearanceState: (input: {
    actor: Actor;
  }) => RepositoryEffect<FolderClearanceState | null>;
  readonly readFolderDraft: (input: {
    actorId: string;
  }) => RepositoryEffect<FolderDraftRow | null>;
  readonly readStudentRequirements: (input: {
    userId: string;
  }) => RepositoryEffect<StudentRequirementsFacts>;
  readonly readUploadFile: (input: {
    fileSlug: string;
  }) => RepositoryEffect<RequirementUploadFileFact | null>;
  readonly removeDraft: (
    input: RemoveRequirementDraftRecordInput
  ) => RepositoryEffect<RemoveRequirementDraftRecordResult>;
  readonly saveDraft: (
    input: SaveRequirementDraftRecordInput
  ) => RepositoryEffect<SaveRequirementDraftRecordResult>;
  readonly saveFolderDraft: (input: {
    actorId: string;
    files: FolderDraftFiles;
    outsideCompanyAddress: string | null;
    outsideCompanyName: string | null;
    route: FolderDraftRoute | null;
  }) => RepositoryEffect<FolderDraftRow>;
  readonly submitFolder: (
    input: SubmitRequirementFolderRecordInput
  ) => RepositoryEffect<SubmitRequirementFolderRecordResult>;
  readonly recordPhysicalReceipt: (
    input: RecordPhysicalReceiptInput
  ) => RepositoryEffect<RecordPhysicalReceiptResult>;
  readonly reviewRequirement: (
    input: ReviewRequirementInput
  ) => RepositoryEffect<ReviewRequirementResult>;
  readonly submitRequirement: (
    input: SubmitRequirementRecordInput
  ) => RepositoryEffect<SubmitRequirementRecordResult>;
  readonly updateRequirementMode: (
    input: UpdateRequirementModeInput
  ) => RepositoryEffect<UpdateRequirementModeResult>;
}

export class StudentRequirementsRepository extends Context.Service<
  StudentRequirementsRepository,
  RequirementsRepositoryContract
>()("catalyst-v2/requirements/StudentRequirementsRepository") {}
