import type { OjtRecordsError } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  MoaCoverageFact,
  OvertimeAuthorizationFact,
  PlacementCreditTimeFact,
  PlacementHoldFact,
} from "@core/modules/ojt-records/domain/work-eligibility";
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
  readonly coveredFrom: string;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly createdAt: string;
  readonly coveredProgramId: string | null;
  readonly documentId: string | null;
  readonly notes: string | null;
  readonly placementId: string;
  readonly verifiedAt: string;
  readonly verifiedById: string;
  readonly verifiedByName: string | null;
}

export interface SharedMoaCoverageRow {
  readonly agreementReference: string;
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
  readonly placementId: string;
  readonly slug: string;
  readonly studentId: string;
  readonly submittedAt: string;
}

export interface PlacementCreditFactRow {
  readonly approvedMinutesTotal: number;
  readonly carryOverMinutes: number;
  readonly creditCeilingMinutes: number | null;
  readonly initialRequirementsCleared: boolean;
  readonly overtimeAuthorizations: readonly OvertimeAuthorizationFact[];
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

export interface CreateMoaCoverageInput {
  readonly agreementReference: string | null;
  readonly coveredFrom: string;
  readonly coveredProgramId: string | null;
  readonly coveredUntil: string | null;
  readonly coveredWorkplace: string | null;
  readonly documentId: string | null;
  readonly notes: string | null;
  readonly notarized: boolean;
  readonly placementId: string;
  readonly verifiedById: string;
}

export interface CreateHoldInput {
  readonly createdById: string;
  readonly endsOn: string | null;
  readonly placementId: string;
  readonly reason: string;
  readonly source: "school" | "company";
  readonly startsOn: string;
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
  readonly maxMinutes: number | null;
  readonly placementId: string;
  readonly studentId: string;
}

export interface DecideOvertimeAuthorizationInput {
  readonly decision: "approve" | "deny";
  readonly decidedById: string;
  readonly reason: string | null;
  readonly slug: string;
}

export interface WorkRecordsRepositoryContract {
  readonly createHold: (
    input: CreateHoldInput
  ) => Effect.Effect<PlacementHoldRow, OjtRecordsError>;
  readonly createMoaCoverage: (
    input: CreateMoaCoverageInput
  ) => Effect.Effect<MoaCoverageRow, OjtRecordsError>;
  readonly createOvertimeAuthorization: (
    input: CreateOvertimeAuthorizationInput
  ) => Effect.Effect<OvertimeAuthorizationRow, OjtRecordsError>;
  readonly decideOvertimeAuthorization: (
    input: DecideOvertimeAuthorizationInput
  ) => Effect.Effect<OvertimeAuthorizationRow, OjtRecordsError>;
  readonly listForAdviser: (
    adviserId: string
  ) => Effect.Effect<WorkPlacementContext[], OjtRecordsError>;
  readonly listForRepresentative: (
    userId: string
  ) => Effect.Effect<WorkPlacementContext[], OjtRecordsError>;
  readonly listForStudent: (
    studentId: string
  ) => Effect.Effect<WorkPlacementContext[], OjtRecordsError>;
  readonly listHolds: (
    placementId: string
  ) => Effect.Effect<PlacementHoldRow[], OjtRecordsError>;
  readonly listMoaCoverages: (
    placementId: string
  ) => Effect.Effect<MoaCoverageRow[], OjtRecordsError>;
  readonly listSharedMoaCoverages: (input: {
    agreementReference: string | null;
  }) => Effect.Effect<SharedMoaCoverageRow[], OjtRecordsError>;
  readonly listOvertimeAuthorizations: (
    placementId: string
  ) => Effect.Effect<OvertimeAuthorizationRow[], OjtRecordsError>;
  readonly readCreditFacts: (
    placement: WorkPlacementContext
  ) => Effect.Effect<PlacementCreditFactRow, OjtRecordsError>;
  readonly readLedgerFacts: (
    placement: WorkPlacementContext
  ) => Effect.Effect<LedgerPlacementFacts, OjtRecordsError>;
  readonly readPlacementBySlug: (
    slug: string
  ) => Effect.Effect<WorkPlacementContext | null, OjtRecordsError>;
  readonly releaseCreditOnce: (input: {
    now: Date;
    placementId: string;
  }) => Effect.Effect<boolean, OjtRecordsError>;
  readonly readRepresentativePlacementBySlug: (
    userId: string,
    slug: string
  ) => Effect.Effect<WorkPlacementContext | null, OjtRecordsError>;
  readonly releaseHold: (
    input: ReleaseHoldInput
  ) => Effect.Effect<PlacementHoldRow, OjtRecordsError>;
}

export class WorkRecordsRepository extends Context.Service<
  WorkRecordsRepository,
  WorkRecordsRepositoryContract
>()("catalyst-v2/ojt-records/WorkRecordsRepository") {}
