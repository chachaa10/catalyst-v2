import type { OrganizationsError } from "@core/modules/organizations/application/organizations-errors";
import { Context } from "effect";
import type { Effect } from "effect";

type WorkflowEffect<A> = Effect.Effect<A, OrganizationsError>;

export interface AuthorityCompanySummary {
  readonly address: string;
  readonly id: string;
  readonly institutionId: string;
  readonly registeredName: string;
  readonly slug: string;
  readonly status: string;
}

export interface AuthorityCompanyHost {
  readonly address: string;
  readonly employerUserId: string | null;
  readonly id: string;
  readonly industry: string;
  readonly recordVersion: number;
  readonly registeredName: string;
  readonly slug: string;
}

export interface AuthorityRepresentativeDetails {
  readonly fullName: string;
  readonly jobTitle: string | null;
}

export interface AuthorityCompanyWorkflowContract {
  readonly assignCompanyEmployer: (input: {
    companyId: string;
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly changeRepresentativeEmail: (input: {
    companyId: string;
    email: string;
    userId: string;
  }) => WorkflowEffect<number>;
  readonly changeRepresentativeFullName: (input: {
    companyId: string;
    fullName: string;
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly changeRepresentativeJobTitle: (input: {
    companyId: string;
    jobTitle: string;
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly completeCompanyAuthorityChange: (input: {
    address?: string;
    companyId: string;
    registeredName?: string;
  }) => WorkflowEffect<boolean>;
  readonly findActiveAuthorizedRepresentativeForUser: (input: {
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly findAuthorityRepresentative: (input: {
    companyId: string;
    userId: string;
  }) => WorkflowEffect<AuthorityRepresentativeDetails | null>;
  readonly findOwnedCompany: (input: {
    institutionId: string | null;
    userId: string;
  }) => WorkflowEffect<AuthorityCompanySummary | null>;
  readonly findVerifiedHostById: (input: {
    companyId: string;
    institutionId: string;
  }) => WorkflowEffect<AuthorityCompanyHost | null>;
  readonly hasAuthorizedRepresentativeElsewhere: (input: {
    companyIdExcluding: string;
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly hasOtherEmployerCompany: (input: {
    companyIdExcluding: string;
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly lockVerifiedHostById: (input: {
    companyId: string;
    institutionId: string;
  }) => WorkflowEffect<AuthorityCompanyHost | null>;
  readonly lockVerifiedHostBySlug: (input: {
    institutionId: string;
    slug: string;
  }) => WorkflowEffect<AuthorityCompanyHost | null>;
  readonly replaceCompanyRepresentative: (input: {
    applicantEmail: string;
    applicantId: string;
    applicantName: string;
    companyId: string;
    now: Date;
    previousUserId: string | null;
  }) => WorkflowEffect<boolean>;
  readonly searchVerifiedHosts: (input: {
    institutionId: string;
    query: string;
    unrepresentedOnly: boolean;
  }) => WorkflowEffect<readonly AuthorityCompanyHost[]>;
}

export class AuthorityCompanyWorkflow extends Context.Service<
  AuthorityCompanyWorkflow,
  AuthorityCompanyWorkflowContract
>()("catalyst-v2/organizations/AuthorityCompanyWorkflow") {}
