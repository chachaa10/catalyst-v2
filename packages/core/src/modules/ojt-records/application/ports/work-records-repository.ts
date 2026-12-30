import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  MoaCoverageFact,
  OvertimeAuthorizationFact,
  PlacementCreditTimeFact,
  PlacementHoldFact,
} from "@core/modules/ojt-records/domain/work-eligibility";
import type { StudentRequirementsRepository } from "@core/modules/requirements/requirements.public";
import { Context } from "effect";
import type { Effect } from "effect";

export interface WorkPlacementContext {
  readonly adviserId: string | null;
  readonly adviserName: string | null;
  readonly branchName: string | null;
  readonly carryOverMinutes: number;
  readonly companyEmployerUserId: string | null;
  readonly companyId: string;
  readonly companyName: string;
  readonly confirmedAt: string;
  readonly creditCeilingHoursSnapshot: number | null;
  readonly deployedAt: string | null;
  readonly externalRequestId: string | null;
  readonly officialStartDate: string | null;
  readonly dailyLimitMinutesSnapshot: number;
  readonly pefAttained?: boolean;
  readonly pefThresholdHoursSnapshot: number | null;
  readonly placementId: string;
  readonly positionTitle: string;
  readonly programCode: string;
  readonly programId: string;
  readonly programName: string;
  readonly requiredHoursSnapshot: number;
  readonly schedule: string | null;
  readonly sectionId: string | null;
  readonly sectionName: string | null;
  readonly semesterEndDate: string | null;
  readonly slug: string;
  readonly source: "internal" | "external";
  readonly status: string;
  readonly studentEmail: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentNumber: string | null;
  readonly termId: string | null;
  readonly yearLevel: number | null;
}

export interface MoaCoverageRow extends MoaCoverageFact {
  readonly companyId: string;
  readonly createdAt: string;
  readonly documentId: string | null;
  readonly notes: string | null;
  readonly placementId: string;
  readonly proposalId: string | null;
  readonly sharedAgreementId: string | null;
  readonly verifiedAt: string;
  readonly verifiedById: string;
  readonly verifiedByName: string | null;
}

export interface MoaCoverageStatusRow {
  readonly agreementReference: string | null;
  readonly coveredFrom: string;
  readonly coveredProgramId: string | null;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly isActive: boolean;
  readonly notarized: boolean;
  readonly slug: string;
}

export type MoaCoverageListRow = MoaCoverageRow | MoaCoverageStatusRow;

export interface SharedMoaCoverageRow {
  readonly agreementReference: string;
  readonly companyId: string;
  readonly companyName: string;
  readonly coveredFrom: string;
  readonly coveredProgramId: string | null;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly createdAt: string;
  readonly documentId: string | null;
  readonly isActive: boolean;
  readonly notes: string | null;
  readonly notarized: boolean;
  readonly proposalId: string | null;
  readonly sharedAgreementId: string | null;
  readonly slug: string;
  readonly status: "active" | "inactive";
  readonly verifiedAt: string;
  readonly verifiedById: string;
  readonly verifiedByName: string | null;
}

export interface PlacementHoldRow extends PlacementHoldFact {
  readonly createdAt: string;
  readonly createdById: string;
  readonly createdByName: string | null;
  readonly idempotencyKey: string | null;
  readonly placementId: string;
  readonly reason: string;
  readonly releaseReason: string | null;
  readonly releasedAt: string | null;
  readonly releasedById: string | null;
  readonly slug: string;
  readonly source: "school" | "company";
  readonly startsOn: string;
  readonly endsOn: string | null;
}

export interface OvertimeAuthorizationRow extends OvertimeAuthorizationFact {
  readonly conditions: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly decidedById: string | null;
  readonly decidedByName: string | null;
  readonly decisionReason: string | null;
  readonly documentFileName: string | null;
  readonly documentId: string;
  readonly idempotencyKey: string | null;
  readonly placementId: string;
  readonly slug: string;
  readonly studentId: string;
  readonly submittedAt: string;
}

export interface PlacementCreditFactRow {
  readonly coverages: readonly MoaCoverageFact[];
  readonly carryOverMinutes: number;
  readonly creditCeilingMinutes: number | null;
  readonly dailyLimitMinutes: number;
  readonly initialRequirementsCleared: boolean;
  readonly moaCoverageConfirmed: boolean;
  readonly overtimeAuthorizations: readonly OvertimeAuthorizationFact[];
  readonly pefAttained?: boolean;
  readonly pefThresholdMinutes: number | null;
  readonly targetMinutes: number | null;
  readonly timeRecords: readonly PlacementCreditTimeFact[];
}

export interface LedgerPlacementFacts {
  readonly adviserName: string | null;
  readonly companyName: string;
  readonly officialStartDate: string | null;
  readonly positionTitle: string;
  readonly programCode: string;
  readonly programName: string;
  readonly schedule: string | null;
  readonly sectionName: string | null;
  readonly semesterEndDate: string | null;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentNumber: string | null;
  readonly supervisorName: string | null;
}

export interface LedgerDepartmentPeriod {
  readonly department: string;
  readonly endedOn: string | null;
  readonly notes?: string | null;
  readonly startedOn: string;
}

export interface StoredPlacementLedger {
  readonly departmentPeriods: readonly LedgerDepartmentPeriod[];
  readonly privateDetails: string | null;
}

export interface MoaProposalRow {
  readonly agreementReference: string | null;
  readonly createdAt: string;
  readonly documentId: string | null;
  readonly id: string;
  readonly kind: "revision" | "company_terms";
  readonly placementId: string;
  readonly reviewReason: string | null;
  readonly reviewedAt: string | null;
  readonly reviewedById: string | null;
  readonly reviewedByName: string | null;
  readonly slug: string;
  readonly status: "submitted" | "approved" | "rejected";
  readonly studentId: string;
  readonly terms: string;
}

export interface MoaProposalStatusRow {
  readonly agreementReference: string | null;
  readonly createdAt: string;
  readonly id: string;
  readonly kind: "revision" | "company_terms";
  readonly reviewedAt: string | null;
  readonly slug: string;
  readonly status: "submitted" | "approved" | "rejected";
}

export type MoaProposalListRow = MoaProposalRow | MoaProposalStatusRow;

export interface CreateMoaCoverageInput {
  readonly agreementReference: string | null;
  readonly companyId: string;
  readonly coveredFrom: string;
  readonly coveredProgramId: string | null;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly documentId: string | null;
  readonly notes: string | null;
  readonly notarized: boolean;
  readonly placementId: string;
  readonly proposalId: string | null;
  readonly sharedAgreementId: string | null;
  readonly verifiedById: string;
}

export interface CreateHoldInput {
  readonly createdById: string;
  readonly endsOn: string | null;
  readonly idempotencyKey: string | null;
  readonly placementId: string;
  readonly reason: string;
  readonly source: "school" | "company";
  readonly startsOn: string;
}

export interface CreateHoldResult {
  readonly created: boolean;
  readonly row: PlacementHoldRow;
}

export interface ReleaseHoldInput {
  readonly holdSlug: string;
  readonly placementId: string;
  readonly reason: string;
  readonly releasedById: string;
}

export interface CreateOvertimeAuthorizationInput {
  readonly conditions: string | null;
  readonly coveredFrom: string;
  readonly coveredUntil: string | null;
  readonly documentId: string;
  readonly idempotencyKey: string | null;
  readonly maxMinutes: number | null;
  readonly placementId: string;
  readonly studentId: string;
}

export interface CreateOvertimeAuthorizationResult {
  readonly created: boolean;
  readonly row: OvertimeAuthorizationRow;
}

export interface DecideOvertimeAuthorizationInput {
  readonly decision: "approve" | "deny";
  readonly decidedById: string;
  readonly placementId: string;
  readonly reason: string | null;
  readonly slug: string;
}

export interface CreateMoaProposalInput {
  readonly agreementReference: string | null;
  readonly documentId: string | null;
  readonly kind: "revision" | "company_terms";
  readonly placementId: string;
  readonly studentId: string;
  readonly terms: string;
}

export interface ReviewMoaProposalInput {
  readonly decision: "approve" | "reject";
  readonly placementId: string;
  readonly proposalSlug: string;
  readonly reason: string | null;
  readonly reviewedById: string;
}

export interface SaveLedgerInput {
  readonly departmentPeriods: readonly LedgerDepartmentPeriod[];
  readonly placementId: string;
  readonly privateDetails: string | null;
  readonly updatedById: string;
}

export interface PefEntry {
  fileSlug?: string | null;
  kind: string;
  score: number | null;
  feedback: string | null;
  storageKey: string | null;
}

export interface WorkRecordsRepositoryContract {
  readonly unplacedStudents: (
    adviserId: string
  ) => Effect.Effect<readonly string[][], OjtRecordsError>;
  readonly evaluationRows: (
    adviserId: string,
    slugs: readonly string[]
  ) => Effect.Effect<
    readonly {
      slug: string;
      section: string;
      weeks: string[][];
      agreements: string[][];
      term: string;
      kind: string | null;
      score: number | null;
    }[],
    OjtRecordsError
  >;
  readonly pefAdviserEmail: (
    adviserId: string
  ) => Effect.Effect<string | null, OjtRecordsError>;
  readonly completionFacts: (
    slugs: readonly string[],
    today: string
  ) => Effect.Effect<
    {
      slug: string;
      hours: number | null;
      ledger: boolean;
      recorded: Date | null;
      approved: boolean;
      completed: Date | null;
      unresolved: boolean;
      wars: boolean;
      score: number | null;
    }[],
    OjtRecordsError
  >;
  readonly finalize: (
    slug: string,
    adviserId: string,
    now: Date,
    date: string | null
  ) => Effect.Effect<boolean, OjtRecordsError>;
  readonly lockCompletion: (
    slug: string,
    adviserId: string
  ) => Effect.Effect<void, OjtRecordsError>;
  readonly lockPef: (slug: string) => Effect.Effect<void, OjtRecordsError>;
  readonly pefHistory: (
    placementId: string,
    scanId?: string,
    scanOffset?: number
  ) => Effect.Effect<
    (PefEntry & { id: string; createdAt: string })[],
    OjtRecordsError
  >;
  readonly appendPef: (
    placementId: string,
    entry: PefEntry
  ) => Effect.Effect<string, OjtRecordsError>;
  readonly latestCertificateHours: (
    placementId: string
  ) => Effect.Effect<number | null, OjtRecordsError>;
  readonly recordCertificate: (input: {
    placementId: string;
    adviserId: string;
    certifiedHours: number;
  }) => Effect.Effect<void, OjtRecordsError>;
  readonly createHold: (
    input: CreateHoldInput
  ) => Effect.Effect<CreateHoldResult, OjtRecordsError>;
  readonly createMoaCoverage: (
    input: CreateMoaCoverageInput
  ) => Effect.Effect<MoaCoverageRow, OjtRecordsError>;
  readonly createMoaProposal: (
    input: CreateMoaProposalInput
  ) => Effect.Effect<MoaProposalRow, OjtRecordsError>;
  readonly createOvertimeAuthorization: (
    input: CreateOvertimeAuthorizationInput
  ) => Effect.Effect<CreateOvertimeAuthorizationResult, OjtRecordsError>;
  readonly decideOvertimeAuthorization: (
    input: DecideOvertimeAuthorizationInput
  ) => Effect.Effect<OvertimeAuthorizationRow, OjtRecordsError>;
  readonly hasActiveAdviserAssignment: (input: {
    adviserId: string;
    programId: string;
    sectionId: string | null;
    termId: string | null;
  }) => Effect.Effect<boolean, OjtRecordsError>;
  readonly listForAdviser: (
    adviserId: string,
    page: { limit: number; offset: number }
  ) => Effect.Effect<WorkPlacementContext[], OjtRecordsError>;
  readonly listForRepresentative: (
    userId: string,
    page: { limit: number; offset: number }
  ) => Effect.Effect<WorkPlacementContext[], OjtRecordsError>;
  readonly listHolds: (
    placementId: string,
    activeOn?: string
  ) => Effect.Effect<PlacementHoldRow[], OjtRecordsError>;
  readonly listMoaCoverages: (
    placementId: string
  ) => Effect.Effect<MoaCoverageRow[], OjtRecordsError>;
  readonly listMoaProposals: (
    placementId: string
  ) => Effect.Effect<MoaProposalRow[], OjtRecordsError>;
  readonly listSharedMoaCoverages: (input: {
    adviserId: string | null;
    agreementReference: string | null;
    limit: number;
    offset: number;
  }) => Effect.Effect<SharedMoaCoverageRow[], OjtRecordsError>;
  readonly listOvertimeAuthorizations: (
    placementId: string
  ) => Effect.Effect<OvertimeAuthorizationRow[], OjtRecordsError>;
  readonly readCreditFacts: (
    placement: WorkPlacementContext
  ) => Effect.Effect<
    PlacementCreditFactRow,
    OjtRecordsError,
    StudentRequirementsRepository
  >;
  readonly readCreditFactsForPlacements: (
    placements: readonly WorkPlacementContext[]
  ) => Effect.Effect<
    PlacementCreditFactRow[],
    OjtRecordsError,
    StudentRequirementsRepository
  >;
  readonly readLedgerFacts: (
    placement: WorkPlacementContext
  ) => Effect.Effect<LedgerPlacementFacts, OjtRecordsError>;
  readonly readLedgerState: (
    placement: WorkPlacementContext
  ) => Effect.Effect<StoredPlacementLedger, OjtRecordsError>;
  readonly readPlacementBySlug: (
    slug: string
  ) => Effect.Effect<WorkPlacementContext | null, OjtRecordsError>;
  readonly milestoneRepresentative: (
    placementId: string
  ) => Effect.Effect<{ email: string; userId: string } | null, OjtRecordsError>;
  readonly releaseCreditOnce: (input: {
    milestone: "creditReleasedAt" | "pefUnlockedAt" | "creditTargetReachedAt";
    now: Date;
    placementId: string;
  }) => Effect.Effect<boolean, OjtRecordsError>;
  readonly releaseHold: (
    input: ReleaseHoldInput
  ) => Effect.Effect<PlacementHoldRow, OjtRecordsError>;
  readonly reviewMoaProposal: (
    input: ReviewMoaProposalInput
  ) => Effect.Effect<MoaProposalRow, OjtRecordsError>;
  readonly saveLedger: (
    input: SaveLedgerInput
  ) => Effect.Effect<StoredPlacementLedger, OjtRecordsError>;
}

export class WorkRecordsRepository extends Context.Service<
  WorkRecordsRepository,
  WorkRecordsRepositoryContract
>()("catalyst-v2/ojt-records/WorkRecordsRepository") {}
