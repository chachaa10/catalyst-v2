import type { AuditInput } from "@core/modules/audit/audit.public";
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

export type VerificationNoticeKind =
  | "assigned_review"
  | "automatic_release"
  | "decision"
  | "inactivity_reminder"
  | "interview_cancelled"
  | "resubmission"
  | "vacancy";

export interface VerificationNoticeEvent {
  readonly body: string;
  readonly dedupeKey?: string;
  readonly external?: boolean;
  readonly kind?: VerificationNoticeKind;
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
