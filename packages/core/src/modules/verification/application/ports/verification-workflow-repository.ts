import type { AuditInput } from "@core/modules/audit/audit.public";
import type { AuthorityAccountWorkflow } from "@core/modules/identity/identity.public";
import type { AuthorityCompanyWorkflow } from "@core/modules/organizations/organizations.public";
import type { VerificationError } from "@core/modules/verification/application/verification-errors";
import type { AuthorityField } from "@core/modules/verification/domain/authority-policy";
import type {
  AuthorityDecisionInput,
  AuthorityRequestInput,
} from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

export type WorkflowEffect<A, R = never> = Effect.Effect<
  A,
  VerificationError,
  R
>;

export type AuthorityWorkflowServices =
  | AuthorityAccountWorkflow
  | AuthorityCompanyWorkflow;

export interface VerificationNoticeRecipient {
  readonly email: string;
  readonly id: string;
  readonly role: string;
}

export interface VerificationNoticeEvent {
  readonly body: string;
  readonly dedupeKey?: string;
  readonly external?: boolean;
  readonly kind?: "interview_cancelled";
  readonly recipient: VerificationNoticeRecipient;
  readonly relatedId: string | null;
  readonly relatedType: string | null;
  readonly title: string;
  readonly variables?: Record<string, string>;
}

export interface VerificationEmailEvent {
  readonly availableAt?: Date;
  readonly idempotencyKey?: string;
  readonly subject: string;
  readonly subjectType: string;
  readonly text: string;
  readonly to: string;
  readonly userId?: string;
}

export interface WorkflowResult<T> {
  readonly auditEvents: readonly AuditInput[];
  readonly emailEvents?: readonly VerificationEmailEvent[];
  readonly noticeEvents: readonly VerificationNoticeEvent[];
  readonly value: T;
}

export interface AuthorityDeskHost {
  readonly address: string;
  readonly own: boolean;
  readonly registeredName: string;
  readonly represented: boolean;
  readonly slug: string;
}

export interface AuthorityReviewView {
  readonly applicant: string;
  readonly company: string;
  readonly evidence: string;
  readonly field: AuthorityField;
  readonly from: string;
  readonly kind: string;
  readonly reason: string;
  readonly value: string;
}

export type VerificationQueueKind =
  | "registration"
  | "proposal"
  | "claim"
  | "replacement"
  | "change"
  | "renewal";

export type VerificationQueueStatus =
  | "submitted"
  | "reviewing"
  | "revision"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "withdrawn";

export type VerificationQueueViewName =
  | "all"
  | "completed"
  | "mine"
  | "resubmitted"
  | "revision"
  | "unassigned";

export interface VerificationQueueRow {
  readonly city: string;
  readonly claimable: boolean;
  readonly companyName: string;
  readonly duplicates: readonly string[];
  readonly industry: string;
  readonly kind: VerificationQueueKind;
  readonly missing: readonly string[];
  readonly myStatus: VerificationQueueStatus | null;
  readonly organizationType: string;
  readonly province: string;
  readonly reference: string;
  readonly submittedAt: Date;
  readonly waitingDays: number;
}

export interface VerificationQueueView {
  readonly auditors: readonly { readonly id: string; readonly name: string }[];
  readonly rows: readonly VerificationQueueRow[];
  readonly view: VerificationQueueViewName;
}

export interface AdminVerificationAssignmentRow {
  readonly assignedAuditorId: string | null;
  readonly assignedAuditorName: string | null;
  readonly companyName: string;
  readonly reference: string;
  readonly status: VerificationQueueStatus;
}

export interface AdminVerificationAssignments {
  readonly auditors: readonly { readonly id: string; readonly name: string }[];
  readonly requests: readonly AdminVerificationAssignmentRow[];
}

export interface VerificationQueueFilters {
  readonly assigned?: string | undefined;
  readonly date?: string | undefined;
  readonly kind?: VerificationQueueKind | undefined;
  readonly status?: VerificationQueueStatus | undefined;
  readonly view?: VerificationQueueViewName | undefined;
}

export interface VerificationCommandInput {
  readonly action:
    | "claim"
    | "note"
    | "clarify"
    | "revision"
    | "resubmit"
    | "approve"
    | "reject"
    | "withdraw"
    | "reassign";
  readonly reference: string;
  readonly target?: string | undefined;
  readonly text?: string | undefined;
}

export interface SubmitVerificationInput {
  readonly applicantId: string;
  readonly city: string;
  readonly companyName: string;
  readonly duplicates: readonly string[];
  readonly industry: string;
  readonly institutionId: string;
  readonly kind:
    | "claim"
    | "change"
    | "proposal"
    | "registration"
    | "renewal"
    | "replacement";
  readonly organizationType: string;
  readonly provided: readonly string[];
  readonly province: string;
  readonly reference: string;
  readonly required: readonly string[];
}

export interface VerificationWorkflowRepositoryContract {
  readonly adminVerificationAssignments: (input: {
    actor: Actor;
    search?: string | undefined;
  }) => WorkflowEffect<AdminVerificationAssignments>;
  readonly authorityDesk: (
    actor: Actor,
    search?: string
  ) => WorkflowEffect<AuthorityDeskHost[] | null, AuthorityWorkflowServices>;
  readonly authorityReview: (input: {
    actor: Actor;
    now: Date;
    reference: string;
  }) => WorkflowEffect<AuthorityReviewView | null, AuthorityWorkflowServices>;
  readonly decideAuthority: (input: {
    action: AuthorityDecisionInput["decision"];
    actor: Actor;
    category?: string | undefined;
    now: Date;
    reason: string;
    reference: string;
  }) => WorkflowEffect<WorkflowResult<boolean>, AuthorityWorkflowServices>;
  readonly issueAuthorityEmail: (
    actor: Actor,
    address: string,
    now: Date
  ) => WorkflowEffect<WorkflowResult<string | null>, AuthorityWorkflowServices>;
  readonly requestAuthority: (input: {
    actor: Actor;
    input: AuthorityRequestInput;
    now: Date;
  }) => WorkflowEffect<
    WorkflowResult<string | null>,
    AuthorityWorkflowServices
  >;
  readonly isVerificationEvidence: (
    storageKey: string
  ) => WorkflowEffect<boolean>;
  readonly submitVerification: (
    input: SubmitVerificationInput
  ) => WorkflowEffect<boolean>;
  readonly sweepVerification: (
    now: Date
  ) => WorkflowEffect<WorkflowResult<number>>;
  readonly updateVerification: (input: {
    actor: Actor;
    command: VerificationCommandInput;
    now: Date;
  }) => WorkflowEffect<WorkflowResult<boolean>>;
  readonly verificationQueue: (input: {
    actor: Actor;
    filters: VerificationQueueFilters;
    now: Date;
  }) => WorkflowEffect<VerificationQueueView>;
}

export class VerificationWorkflowRepository extends Context.Service<
  VerificationWorkflowRepository,
  VerificationWorkflowRepositoryContract
>()("catalyst-v2/verification/VerificationWorkflowRepository") {}
