import type { AuditInput } from "@core/modules/audit/audit.public";
import type { AdminNoticeInput } from "@core/modules/notifications/notifications.public";
import type { OrganizationsError } from "@core/modules/organizations/application/organizations-errors";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
} from "@core/modules/organizations/domain/company-policy";
import { Context } from "effect";
import type { Effect } from "effect";

type RepositoryEffect<A> = Effect.Effect<A, OrganizationsError>;

export type CompanyAccreditation = "active" | "expired" | "pending";

export interface AuditEvents {
  readonly auditEvents: readonly AuditInput[];
}

export type NoticeEvent = AdminNoticeInput & { readonly availableAt: Date };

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
  representativeEmail: string | null;
  representativeName: string | null;
  representativeUserId: string | null;
  suspensionReason: string | null;
  vacantAt: string | null;
  vacancyReason: string | null;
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

export interface EmployerSignupOutcome
  extends EmployerSignupResult, AuditEvents {}

export interface MembershipRequestOutcome extends AuditEvents {
  readonly membership: MembershipRow;
  readonly noticeEvents: readonly NoticeEvent[];
}

export interface CompanyDecisionOutcome extends AuditEvents {
  readonly company: CompanyDetail;
}

export interface MembershipDecisionOutcome extends AuditEvents {
  readonly membership: MembershipRow;
}

export interface CompanyResubmitOutcome extends AuditEvents {
  readonly company: CompanyDetail;
}

export interface OrganizationsRepositoryPort {
  readonly actorIsActiveEmployer: (input: {
    userId: string;
  }) => RepositoryEffect<boolean>;

  readonly findCompaniesByAddress: (input: {
    address: string;
  }) => RepositoryEffect<CompanyIdentity[]>;

  readonly listCompanyPlacements: (input: {
    companyId: string;
    search: string;
  }) => RepositoryEffect<CompanyPlacementRow[]>;

  readonly listOwnMemberships: (input: {
    userId: string;
  }) => RepositoryEffect<MembershipRow[]>;

  readonly membershipIsActive: (input: {
    companyId: string;
    userId: string;
  }) => RepositoryEffect<boolean>;

  readonly requestMembership: (input: {
    actorId: string;
    actorName: string;
    actorRole: string;
    companyId: string;
    now: Date;
    proofFileId: string;
  }) => RepositoryEffect<MembershipRequestOutcome>;
  readonly decideCompany: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) => RepositoryEffect<CompanyDecisionOutcome>;
  readonly decideMembership: (input: {
    actorId: string;
    actorRole: string;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) => RepositoryEffect<MembershipDecisionOutcome>;
  readonly getCompany: (
    id: string,
    viewer: CompanyViewer
  ) => RepositoryEffect<CompanyDetail | null>;
  readonly listCompanies: (query: {
    companyId?: string;
    search: string;
    status?: CompanyStatus;
  }) => RepositoryEffect<CompanyRow[]>;
  readonly listMemberships: (query: {
    companyId?: string;
    search: string;
    status?: MembershipStatus;
  }) => RepositoryEffect<MembershipRow[]>;
  readonly resubmitCompany: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
    companyId: string;
  }) => RepositoryEffect<CompanyResubmitOutcome>;
  readonly signupEmployer: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
  }) => RepositoryEffect<EmployerSignupOutcome>;
  readonly registerEmployer: (input: {
    actorId: string;
    actorRole: string;
    company: CompanyProfileInput;
  }) => RepositoryEffect<EmployerSignupOutcome>;
}

export class OrganizationsRepository extends Context.Service<
  OrganizationsRepository,
  OrganizationsRepositoryPort
>()("catalyst-v2/organizations/OrganizationsRepository") {}
