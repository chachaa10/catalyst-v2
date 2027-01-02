import type { AuditInput } from "@core/modules/audit/audit.public";
import type { AdminNoticeInput } from "@core/modules/notifications/notifications.public";
import type { OrganizationsError } from "@core/modules/organizations/application/organizations-errors";
import type {
  ArchiveBlockerCode,
  CompanyLifecycleState,
  RestorationEvidenceGap,
} from "@core/modules/organizations/domain/company-lifecycle";
import type {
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

export interface PageRows<T> {
  readonly page: number;
  readonly pageCount: number;
  readonly rows: readonly T[];
  readonly size: number;
  readonly total: number;
}

export interface CompanyReportFact {
  name: string;
  industry: string;
  location: string;
  source: string;
  status: string;
  representatives: number;
  reviews: number;
  approved: number;
  published: number;
  postings: number;
  applications: number;
  accepted: number;
  documents: number;
  compliant: number;
  agreements: number;
  current: number;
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

export interface CompanyDirectoryRow {
  archivedAt: string | null;
  archiveReason: string | null;
  id: string;
  lastRecruitmentActivityAt: string | null;
  name: string;
  status: CompanyLifecycleState;
  statusReason: string | null;
  verifiedAt: string | null;
}

export interface CompanyLifecycleHistoryRow {
  action: string;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
  id: string;
  reason: string | null;
  value: string | null;
}

export interface CompanyLifecycleDetail extends CompanyDirectoryRow {
  archivedByName: string | null;
  archivedFromStatus: string | null;
  blockers: readonly ArchiveBlockerCode[];
  evidenceGaps: readonly RestorationEvidenceGap[];
  evidenceRestricted: boolean;
  history: readonly CompanyLifecycleHistoryRow[];
  industry: string;
  postingTakedowns: number;
  restorationPending: boolean;
  suspended: boolean;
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

export interface RepresentativeCompanyProfile {
  readonly companyId: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly description: string | null;
  readonly logoFileSlug: string | null;
  readonly name: string;
  readonly website: string | null;
}

export interface CompanyProfileUpdateOutcome extends AuditEvents {
  readonly company: CompanyDetail;
}

export interface CompanyArchiveOutcome extends AuditEvents {
  readonly company: CompanyLifecycleDetail;
}

export interface CompanyRestoreOutcome extends AuditEvents {
  readonly approvalReused: boolean;
  readonly company: CompanyLifecycleDetail;
  readonly requestedEvidence: readonly RestorationEvidenceGap[];
}

export interface MembershipDecisionOutcome extends AuditEvents {
  readonly membership: MembershipRow;
}

export interface CompanyResubmitOutcome extends AuditEvents {
  readonly company: CompanyDetail;
}

export interface CompanyEvidenceRestorationOutcome extends AuditEvents {
  readonly completed: boolean;
}

export interface OrganizationsRepositoryPort {
  readonly actorIsActiveEmployer: (input: {
    userId: string;
  }) => RepositoryEffect<boolean>;

  readonly archiveCompany: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    institutionId: string | null;
    now: Date;
    reason: string;
    today: Date;
  }) => RepositoryEffect<CompanyArchiveOutcome>;

  readonly getRepresentativeCompanyProfile: (input: {
    actorId: string;
  }) => RepositoryEffect<RepresentativeCompanyProfile | null>;

  readonly updateCompanyProfile: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    now: Date;
    profile: {
      contactEmail?: string | undefined;
      contactPhone?: string | undefined;
      description?: string | undefined;
      logoFileId?: string | null | undefined;
      website?: string | undefined;
    };
  }) => RepositoryEffect<CompanyProfileUpdateOutcome>;

  readonly completeEvidenceRestoration: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
  }) => RepositoryEffect<CompanyEvidenceRestorationOutcome>;

  readonly getCompanyLifecycle: (input: {
    companyId: string;
    institutionId: string | null;
    today: Date;
  }) => RepositoryEffect<CompanyLifecycleDetail | null>;

  readonly companyReportFacts: (input: {
    institution: string;
    actorId: string;
    search: string;
    industry: string;
    location: string;
    status: string;
    presence: string;
    today: Date;
  }) => RepositoryEffect<CompanyReportFact[] | null>;

  readonly companyReportFactsPage: (input: {
    institution: string;
    actorId: string;
    search: string;
    industry: string;
    location: string;
    status: string;
    presence: string;
    today: Date;
    page: number;
    size: number;
  }) => RepositoryEffect<PageRows<CompanyReportFact> | null>;
  readonly listCompanyLifecycle: (input: {
    institutionId: string | null;
    search: string;
    status?: CompanyLifecycleState;
    today: Date;
  }) => RepositoryEffect<CompanyDirectoryRow[]>;

  readonly listCompanyLifecyclePage: (input: {
    institutionId: string | null;
    page: number;
    search: string;
    size: number;
    status?: CompanyLifecycleState;
    today: Date;
  }) => RepositoryEffect<PageRows<CompanyDirectoryRow>>;

  readonly restoreCompany: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    institutionId: string | null;
    now: Date;
    reason: string;
    today: Date;
  }) => RepositoryEffect<CompanyRestoreOutcome>;

  readonly findCompaniesByAddress: (input: {
    address: string;
  }) => RepositoryEffect<CompanyIdentity[]>;

  readonly listCompanyPlacements: (input: {
    companyId: string;
    limit: number | null;
    offset: number;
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
    viewer: CompanyViewer;
  }) => RepositoryEffect<CompanyRow[]>;

  readonly listCompaniesPage: (query: {
    companyId?: string;
    page: number;
    search: string;
    size: number;
    status?: CompanyStatus;
    viewer: CompanyViewer;
  }) => RepositoryEffect<PageRows<CompanyRow>>;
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
