import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type { PlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import type {
  CompanyMode,
  EvidenceType,
  ExternalRequestMetadata,
  ExternalRequestStatus,
  FeedbackSection,
  InternshipInput,
  NewCompanyInput,
  SupervisorInput,
} from "@core/modules/placements/domain/external-registration";
import type { Actor } from "@core/shared/actor";
import type { TransactionService } from "@core/shared/transaction";
import type { Effect } from "effect";

type RepositoryEffect<A> = Effect.Effect<A, PlacementError, TransactionService>;

type WriteEffect<A> = RepositoryEffect<PlacementWriteOutcome<A>>;

export interface ExternalRegistrationRepository {
  readonly listRequests: (
    studentId: string
  ) => RepositoryEffect<readonly RequestListRecord[]>;
  readonly findOngoingPlacement: (
    studentId: string
  ) => RepositoryEffect<OngoingPlacementRecord | null>;
  readonly findOngoingRequest: (
    studentId: string
  ) => RepositoryEffect<OngoingRequestRecord | null>;
  readonly studentPublicKey: (
    studentId: string
  ) => RepositoryEffect<string | null>;
  readonly listVerifiedCompanyCandidates: (
    input?: Record<string, never>
  ) => RepositoryEffect<readonly VerifiedCompanyRecord[]>;
  readonly getVerifiedCompanyCandidate: (
    companySlug: string
  ) => RepositoryEffect<VerifiedCompanyRecord | null>;
  readonly getProofFileRecord: (
    fileSlug: string
  ) => RepositoryEffect<ProofFileRecord | null>;
  readonly recordProofFile: (input: {
    readonly actor: Actor;
    readonly checksumSha256: string | null;
    readonly fileName: string;
    readonly mimeType: string;
    readonly sizeBytes: number;
    readonly storageKey: string;
  }) => WriteEffect<{
    readonly documentId: string;
    readonly scanStatus: string;
  }>;
  readonly getDetail: (
    studentId: string,
    requestSlug: string
  ) => RepositoryEffect<DetailRecord | null>;
  readonly getProofDownload: (
    studentId: string,
    requestSlug: string,
    fileSlug?: string | null
  ) => RepositoryEffect<ProofFileRecord | null>;
  readonly createDraft: (
    input: CreateDraftRepositoryInput
  ) => WriteEffect<{ readonly requestSlug: string }>;
  readonly saveCompanyStep: (
    input: SaveCompanyRepositoryInput
  ) => WriteEffect<{ readonly requestSlug: string }>;
  readonly saveInternshipStep: (
    input: SaveInternshipRepositoryInput
  ) => WriteEffect<{ readonly requestSlug: string }>;
  readonly saveSupervisorStep: (
    input: SaveSupervisorRepositoryInput
  ) => WriteEffect<{ readonly requestSlug: string }>;
  readonly saveDocumentsStep: (
    input: SaveDocumentsRepositoryInput
  ) => WriteEffect<{ readonly requestSlug: string }>;
  readonly submitRequest: (input: SubmitRepositoryInput) => WriteEffect<{
    readonly companyName: string;
    readonly pendingProposal: {
      readonly companyId: string;
      readonly reference: string;
    } | null;
    readonly positionTitle: string;
    readonly requestSlug: string;
    readonly submittedAt: string;
  }>;
  readonly withdrawRequest: (input: WithdrawRepositoryInput) => WriteEffect<{
    readonly companyName: string;
    readonly positionTitle: string;
    readonly previousStatus: string;
  }>;
  readonly reviews: (
    adviserId: string,
    slug?: string
  ) => RepositoryEffect<
    readonly {
      slug: string;
      student: string;
      company: string;
      positionTitle: string;
      supervisor: string;
      contact: string;
      location: string;
      schedule: string;
      proof: string;
      storageKey: string;
      studentId: string;
    }[]
  >;
  readonly approveRequest: (input: {
    actor: Actor;
    requestSlug: string;
  }) => WriteEffect<string>;
  readonly confirmPlacement: (input: {
    readonly actor: Actor;
    readonly requestSlug: string;
  }) => WriteEffect<ConfirmSummaryRecord>;
  readonly discardDraft: (input: {
    readonly actor: Actor;
    readonly requestSlug: string;
  }) => WriteEffect<{
    readonly companyName: string;
    readonly positionTitle: string;
  }>;
  readonly getEditRecord: (
    studentId: string,
    requestSlug: string
  ) => RepositoryEffect<DetailRecord | null>;
}

export interface VerifiedCompanyRecord {
  readonly address: string;
  readonly companyId: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly description: string | null;
  readonly industry: string;
  readonly registeredName: string;
  readonly website: string | null;
}

export interface RequestListRecord {
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly positionTitle: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
  readonly submittedAt: string | null;
  readonly updatedAt: string;
}

export interface OngoingPlacementRecord {
  readonly companyName: string;
  readonly status: string;
}

export interface OngoingRequestRecord {
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly positionTitle: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
}

export interface ProofFileRecord {
  readonly fileName: string;
  readonly mimeType: string;
  readonly scanStatus: string;
  readonly sizeBytes: number;
  readonly slug: string;
  readonly storageKey: string;
  readonly uploadedById: string;
}

export interface ProofVersionRecord {
  readonly evidenceTypeLabel: string;
  readonly fileName: string;
  readonly fileSlug: string;
  readonly mimeType: string;
  readonly scanStatus: string;
  readonly sizeBytes: number;
  readonly versionLabel: string;
}

export interface HistoryRecord {
  readonly action: string;
  readonly createdAt: string;
  readonly key: string;
  readonly metadata: Record<
    string,
    string | number | boolean | string[] | null
  > | null;
  readonly reason: string | null;
}

export interface DetailRecord {
  readonly address: string;
  readonly adviserReviewReason: string | null;
  readonly allowance: string;
  readonly companyCity: string;
  readonly companyContactEmail: string;
  readonly companyContactPhone: string;
  readonly companyDescription: string | null;
  readonly companyIndustry: string;
  readonly companyMode: CompanyMode;
  readonly companyName: string;
  readonly companyReviewStatus: string | null;
  readonly companySlug: string;
  readonly companySource: string;
  readonly companyStatus: string;
  readonly companyWebsite: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly evidenceType: EvidenceType;
  readonly evidenceTypeLabel: string;
  readonly evidenceVersion: string;
  readonly expectedEndDate: string;
  readonly expectedStartDate: string;
  readonly feedback: readonly {
    readonly message: string;
    readonly sections: readonly FeedbackSection[];
    readonly source: "adviser" | "company";
  }[];
  readonly history: readonly HistoryRecord[];
  readonly institutionId: string | null;
  readonly managerReviewReason: string | null;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly otherRequests: readonly {
    readonly companyName: string;
    readonly slug: string;
    readonly status: ExternalRequestStatus;
  }[];
  readonly pendingOffers: readonly {
    readonly applicationSlug: string;
    readonly slug: string;
    readonly status: string;
  }[];
  readonly competingApplications: readonly {
    interviews: readonly string[];
    readonly companyName: string;
    readonly positionTitle: string;
    readonly slug: string;
    readonly status: string;
  }[];
  readonly placement: {
    readonly adviserName: string | null;
    readonly confirmedAt: string;
    readonly requiredHoursSnapshot: number;
    readonly slug: string;
    readonly status: string;
  } | null;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number | null;
  readonly proofFile: ProofFileRecord | null;
  readonly proofFileId: string | null;
  readonly proofVersions: readonly ProofVersionRecord[];
  readonly representative: {
    readonly email: string;
    readonly fullName: string;
    readonly phoneNumber: string | null;
    readonly position: string | null;
  } | null;
  readonly responsibilities: string;
  readonly schedule: string;
  readonly slug: string;
  readonly status: ExternalRequestStatus;
  readonly submittedAt: string | null;
  readonly supervisorAdditionalContact: string;
  readonly supervisorContact: string;
  readonly supervisorDepartment: string;
  readonly supervisorEmail: string;
  readonly supervisorName: string;
  readonly supervisorPhone: string;
  readonly supervisorPosition: string;
  readonly updatedAt: string;
  readonly workArrangement: string | null;
  readonly workLocation: string;
  readonly addressLine: string;
}

export interface CreateDraftRepositoryInput {
  readonly actor: Actor;
  readonly companyMode: CompanyMode;
  readonly companySlug: string | null;
  readonly company: NewCompanyInput | null;
  readonly companyFingerprint: string;
  readonly duplicateConfirmed: boolean;
  readonly duplicateMatches: readonly string[];
  readonly internship: InternshipInput;
  readonly supervisor: SupervisorInput;
  readonly supervisorContact: string;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly proofFileSlug: string;
}

export interface SaveCompanyRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly companyMode: CompanyMode;
  readonly companySlug: string | null;
  readonly company: NewCompanyInput | null;
  readonly companyAction: "create" | "update";
  readonly updateCompanySlug: string | null;
  readonly companyFingerprint: string;
  readonly duplicateConfirmed: boolean;
  readonly duplicateMatches: readonly string[];
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveInternshipRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly internship: InternshipInput;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveSupervisorRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly supervisor: SupervisorInput;
  readonly supervisorContact: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface SaveDocumentsRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly evidenceType: EvidenceType;
  readonly evidenceVersion: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
  readonly proofFileSlug: string | null;
}

export interface SubmitRepositoryInput {
  readonly business: string;
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly metadata: ExternalRequestMetadata;
  readonly notes: string;
}

export interface WithdrawRepositoryInput {
  readonly actor: Actor;
  readonly requestSlug: string;
  readonly reason: string;
}

export interface ConfirmSummaryRecord {
  readonly adviserName: string | null;
  readonly closedApplicationCount: number;
  readonly closedApplicationSlugs: readonly string[];
  readonly closedRequestCount: number;
  readonly closedRequestSlugs: readonly string[];
  readonly companyName: string;
  readonly confirmedAt: string;
  readonly placementSlug: string;
  readonly positionTitle: string;
  readonly requiredHoursSnapshot: number;
  readonly withdrawnOfferCount: number;
  readonly withdrawnOfferSlugs: readonly string[];
}
