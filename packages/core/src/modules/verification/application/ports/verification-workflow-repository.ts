import type { AuditInput } from "@core/modules/audit/audit.public";
import type { DuplicateComparison } from "@core/modules/verification/application/duplicates";
import type { VerificationError } from "@core/modules/verification/application/verification-errors";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

export type WorkflowEffect<A> = Effect.Effect<A, VerificationError>;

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

export interface WorkflowResult<T> {
  readonly auditEvents: readonly AuditInput[];
  readonly noticeEvents: readonly VerificationNoticeEvent[];
  readonly value: T;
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

export interface RegistrationDeskView {
  readonly blocked: boolean;
  readonly candidates: readonly {
    readonly address: string;
    readonly registeredName: string;
  }[];
  readonly contact: string;
  readonly defaults: {
    readonly address: string;
    readonly companyName: string;
    readonly contactEmail: string;
    readonly industry: string;
  };
  readonly draft: Record<string, string>;
  readonly request: {
    readonly history: readonly {
      readonly action: string;
      readonly createdAt: Date;
      readonly text: Record<string, string>;
    }[];
    readonly reference: string;
    readonly revision: number | undefined;
    readonly status: VerificationQueueStatus;
  } | null;
  readonly savedFiles: readonly string[];
  readonly search: string;
  readonly submitted: Record<string, string>;
}

export interface RegistrationReviewView {
  readonly duplicates: DuplicateComparison;
  readonly fields: Record<string, string>;
  readonly history: readonly Record<string, string>[];
  readonly missing: readonly string[];
  readonly proposal: boolean;
  readonly reference: string;
  readonly reviews: readonly {
    readonly notes: string;
    readonly revision: number;
    readonly source: string;
  }[];
  readonly revision: number;
}

export interface RegistrationSubmissionInput {
  declared?: boolean | undefined;
  draft?: boolean | undefined;
  fields: Record<string, string>;
  reference?: string | undefined;
  revision?: number | undefined;
  search?: string | undefined;
}

export interface RegistrationDecisionInput {
  action: "approve" | "revision" | "reject";
  category?: string | undefined;
  confirmed: boolean;
  evidence?: string | undefined;
  feedback: Record<string, string>;
  notes?: string | undefined;
  reference: string;
  revision: number;
  source?: string | undefined;
  summary?: string | undefined;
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
  readonly decideRegistration: (input: {
    actor: Actor;
    input: RegistrationDecisionInput;
    now: Date;
  }) => WorkflowEffect<WorkflowResult<boolean>>;
  readonly enqueueProposal: (input: {
    actor: Actor;
    business: string;
    companyId: bigint;
    now: Date;
    reference: string;
  }) => WorkflowEffect<WorkflowResult<boolean>>;
  readonly isVerificationEvidence: (
    storageKey: string
  ) => WorkflowEffect<boolean>;
  readonly proposalHistory: (
    actor: Actor,
    reference: string
  ) => WorkflowEffect<readonly string[]>;
  readonly registrationDesk: (
    actor: Actor,
    query: string
  ) => WorkflowEffect<RegistrationDeskView | null>;
  readonly registrationPreview: (input: {
    actor: Actor;
    item: string;
    now: Date;
    reference: string;
    revision: number;
  }) => WorkflowEffect<string | null>;
  readonly registrationReview: (
    actor: Actor,
    reference: string,
    now: Date
  ) => WorkflowEffect<RegistrationReviewView | null>;
  readonly resolveDuplicate: (input: {
    actor: Actor;
    candidateCompanyId: string;
    now: Date;
    reason?: string | undefined;
    reference: string;
    status: "confirmed" | "dismissed";
  }) => WorkflowEffect<WorkflowResult<boolean>>;
  readonly saveRegistration: (input: {
    actor: Actor;
    input: RegistrationSubmissionInput;
    now: Date;
  }) => WorkflowEffect<WorkflowResult<string | null>>;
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
  readonly withdrawProposal: (input: {
    applicantId: bigint;
    reference: string;
  }) => WorkflowEffect<void>;
}

export class VerificationWorkflowRepository extends Context.Service<
  VerificationWorkflowRepository,
  VerificationWorkflowRepositoryContract
>()("catalyst-v2/verification/VerificationWorkflowRepository") {}
