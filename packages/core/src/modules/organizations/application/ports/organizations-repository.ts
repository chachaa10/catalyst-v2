import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
} from "@core/modules/organizations/domain/company-policy";
import type { AppError } from "@core/shared/errors";
import { Context } from "effect";
import type { Effect } from "effect";

export type CompanyAccreditation = "active" | "expired" | "pending";

export interface CompanyViewer {
  readonly role: string;
  readonly userId: string;
}

export interface CompanyRow {
  accreditation: CompanyAccreditation | null;
  activePlacements: number;
  id: string;
  industry: string;
  members: number;

  name: string;
  postings: number;
  status: CompanyStatus;
}

export interface CompanyDetail extends CompanyRow {
  address: string;
  contactEmail: string;
  contactName: string;
  description: string | null;
  rejectionReason: string | null;
  suspensionReason: string | null;
  website: string | null;
}

export interface MembershipRow {
  companyName: string;
  userName: string;
  decidedAt: string | null;
  id: string;
  reason: string | null;
  requestedAt: string;
  status: MembershipStatus;
  userId: string;
}

export interface CompanyPlacementRow {
  companyName: string;
  endsAt: string;
  id: string;
  programCode: string;
  startedAt: string;
  status: string;
  studentName: string;
  supervisorName: string | null;
  yearLevel: number;
}

export interface CompanyProfileInput {
  address: string;
  contactEmail: string;
  contactName: string;
  description: string | null;
  industry: string;
  name: string;
  website: string | null;
}

export interface CompanyIdentity {
  address: string;
  id: string;
  name: string;
}

export interface EmployerSignupResult {
  companyId: string;
  membershipId: string;
}

export interface OrganizationsRepositoryPort {
  readonly actorIsActiveEmployer: (input: {
    userId: string;
  }) => Effect.Effect<boolean, AppError>;

  readonly findCompaniesByAddress: (input: {
    address: string;
  }) => Effect.Effect<CompanyIdentity[], AppError>;

  readonly listCompanyPlacements: (input: {
    companyId: string;
    search: string;
  }) => Effect.Effect<CompanyPlacementRow[], AppError>;

  readonly listOwnMemberships: (input: {
    userId: string;
  }) => Effect.Effect<MembershipRow[], AppError>;

  readonly membershipIsActive: (input: {
    companyId: string;
    userId: string;
  }) => Effect.Effect<boolean, AppError>;

  readonly requestMembership: (input: {
    actorId: string;
    actorName: string;
    actorRole: string;
    companyId: string;
    now: Date;
    proofFileId: string;
  }) => Effect.Effect<MembershipRow, AppError>;
  readonly decideCompany: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) => Effect.Effect<CompanyDetail, AppError>;
  readonly decideMembership: (input: {
    actorId: string;
    actorRole: string;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) => Effect.Effect<MembershipRow, AppError>;
  readonly getCompany: (
    id: string,
    viewer: CompanyViewer
  ) => Effect.Effect<CompanyDetail | null, AppError>;
  readonly listCompanies: (query: {
    companyId?: string;
    search: string;
    status?: CompanyStatus;
  }) => Effect.Effect<CompanyRow[], AppError>;
  readonly listMemberships: (query: {
    companyId?: string;
    search: string;
    status?: MembershipStatus;
  }) => Effect.Effect<MembershipRow[], AppError>;
  readonly resubmitCompany: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
    companyId: string;
  }) => Effect.Effect<CompanyDetail, AppError>;
  readonly signupEmployer: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
  }) => Effect.Effect<EmployerSignupResult, AppError>;
  readonly registerEmployer: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
  }) => Effect.Effect<EmployerSignupResult, AppError>;
}

export class OrganizationsRepository extends Context.Service<
  OrganizationsRepository,
  OrganizationsRepositoryPort
>()("catalyst-v2/organizations/OrganizationsRepository") {}
