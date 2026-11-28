import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
  MoaDecision,
  MoaStatus,
} from "../../domain/company-policy";

/** The current accreditation of a company, read from its latest case. */
export type CompanyAccreditation = "active" | "expired" | "pending";

/**
 * The role and the scope that limit a company read. An Admin reads every
 * company. A student, an adviser, an employer, and an auditor read only a
 * company that their own records link to.
 */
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
  /** The end date of the latest MOA. */
  moaEndsAt: string | null;
  moaStatus: MoaStatus | null;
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

/** One student hosted at the employer company. Narrow fields only. */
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

export interface MoaRow {
  companyName: string;
  endsAt: string;
  id: string;
  startsAt: string;
  status: MoaStatus;
  uploadedBy: string;
}

export interface MoaDetail extends MoaRow {
  companyId: string;
  rejectionReason: string | null;
}

/** The company fields that an employer writes at signup and on a resubmit. */
export interface CompanyProfileInput {
  address: string;
  contactEmail: string;
  contactName: string;
  description: string | null;
  industry: string;
  name: string;
  website: string | null;
}

/** The business identity of one company record. BR-024 reads it. */
export interface CompanyIdentity {
  address: string;
  id: string;
  name: string;
}

export interface EmployerSignupResult {
  companyId: string;
  membershipId: string;
}

export interface OrganizationsRepositoryShape {
  /** False when the account is not an active employer account. */
  readonly actorIsActiveEmployer: (input: {
    userId: string;
  }) => Effect.Effect<boolean, AppError>;
  /**
   * The companies at one address, ignoring case.
   * BR-024 reads the business identity before it writes a second record.
   */
  readonly findCompaniesByAddress: (input: {
    address: string;
  }) => Effect.Effect<CompanyIdentity[], AppError>;
  /** The placements of one company with the narrow student fields. */
  readonly listCompanyPlacements: (input: {
    companyId: string;
    search: string;
  }) => Effect.Effect<CompanyPlacementRow[], AppError>;
  /** The memberships of one user across companies. */
  readonly listOwnMemberships: (input: {
    userId: string;
  }) => Effect.Effect<MembershipRow[], AppError>;
  /** True when the user holds an active membership for the company. */
  readonly membershipIsActive: (input: {
    companyId: string;
    userId: string;
  }) => Effect.Effect<boolean, AppError>;
  /**
   * Ask for membership in an existing company.
   * A pending row answers its current state. An active row comes back as it is.
   */
  readonly requestMembership: (input: {
    actorId: string;
    actorName: string;
    actorRole: string;
    companyId: string;
    now: Date;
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
  readonly decideMoa: (input: {
    actorId: string;
    actorRole: string;
    decision: MoaDecision;
    moaId: string;
    reason: string;
  }) => Effect.Effect<MoaDetail, AppError>;
  readonly getCompany: (
    id: string,
    viewer: CompanyViewer
  ) => Effect.Effect<CompanyDetail | null, AppError>;
  readonly getMoa: (id: string) => Effect.Effect<MoaDetail | null, AppError>;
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
  readonly listMoas: (query: {
    search: string;
    status?: MoaStatus;
  }) => Effect.Effect<MoaRow[], AppError>;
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
}

export class OrganizationsRepository extends Context.Service<
  OrganizationsRepository,
  OrganizationsRepositoryShape
>()("catalyst-v2/organizations/OrganizationsRepository") {}
