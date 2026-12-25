import type { VerificationError } from "@core/modules/verification/application/verification-errors";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";
import type { Effect } from "effect";

import type {
  VerificationNoticeEvent,
  WorkflowResult,
} from "./verification-workflow-repository";

export type EvidenceWorkflowEffect<A> = Effect.Effect<A, VerificationError>;

export interface EvidenceRuleView {
  readonly alternatives: string;
  readonly applicability: string;
  readonly correctionInstructions: string;
  readonly createdAt: string;
  readonly formats: string;
  readonly id: string;
  readonly instructions: string;
  readonly justification: string;
  readonly maxKb: number;
  readonly name: string;
  readonly organizationTypes: string;
  readonly required: boolean;
  readonly trackExpiry: boolean;
  readonly version: number;
}

export interface EvidenceSubmissionView {
  readonly decidedAt: string;
  readonly expiry: string;
  readonly feedback: string;
  readonly revision: number;
  readonly ruleId: string;
  readonly ruleVersion: number;
  readonly status: string;
  readonly submittedAt: string;
}

export interface EvidenceDeskItemView {
  readonly canReview: boolean;
  readonly canSubmit: boolean;
  readonly company: string;
  readonly companyId: string;
  readonly corrections: number;
  readonly deadline: string;
  readonly expiry: string;
  readonly extensionStart: string;
  readonly feedback: string;
  readonly id: string;
  readonly latest: EvidenceSubmissionView | null;
  readonly name: string;
  readonly owned: boolean;
  readonly pending: boolean;
  readonly pendingSubmission: EvidenceSubmissionView | null;
  readonly reference: string | null;
  readonly required: boolean;
  readonly restricted: boolean;
  readonly rule: EvidenceRuleView;
  readonly status: string;
  readonly submissionRevision: number | null;
  readonly submitted: string;
  readonly version: number;
}

export interface EvidenceDeskView {
  readonly companies: readonly { readonly id: string; readonly name: string }[];
  readonly items: readonly EvidenceDeskItemView[];
  readonly role: string;
  readonly ruleOptions: readonly EvidenceRuleView[];
  readonly rules: readonly EvidenceRuleView[];
}

export interface EvidenceReviewView {
  readonly checklistVersion: number;
  readonly companyName: string;
  readonly history: readonly EvidenceSubmissionView[];
  readonly obligationId: string;
  readonly obligationVersion: number;
  readonly reference: string;
  readonly rule: EvidenceRuleView;
  readonly submission: {
    readonly expiry: string;
    readonly revision: number;
    readonly ruleVersion: number;
    readonly submittedAt: string;
  };
  readonly submitted: string;
}

export interface EvidenceRuleInput {
  alternatives: string;
  applicability: string;
  correctionInstructions: string;
  formats: string;
  instructions: string;
  justification: string;
  maxKb: number;
  name: string;
  organizationTypes: string;
  required: boolean;
  trackExpiry: boolean;
}

export interface EvidenceComplianceInput {
  companyId: string;
  ruleId: string;
}

export interface EvidenceSubmissionInput {
  expiry: string;
  id: string;
  image: string;
  version: string;
}

export interface EvidenceDecisionInput {
  action: "approve" | "revision" | "reject";
  category?: string | undefined;
  feedback?: string | undefined;
  id: string;
  submissionRevision: number;
  version: string;
}

export interface EvidenceRuleCreated {
  readonly id: string;
  readonly name: string;
  readonly version: number;
}

export interface EvidenceComplianceResult {
  readonly companyName: string;
  readonly obligationId: string;
  readonly ruleName: string;
  readonly ruleVersion: number;
}

export interface EvidenceSubmissionResult {
  readonly expiry: string;
  readonly reference: string;
  readonly revision: number;
  readonly ruleName: string;
  readonly ruleVersion: number;
}

export interface EvidenceDecisionResult {
  readonly action: "approved" | "returned" | "rejected";
  readonly correctionDeadline: string;
  readonly expiry: string;
  readonly reference: string;
  readonly ruleName: string;
  readonly ruleVersion: number;
}

export interface EvidenceDecisionRepositoryValue {
  readonly decision: EvidenceDecisionResult | null;
  readonly restoration: { readonly companyId: string } | null;
}

export interface EvidenceWorkflowResult<T> extends WorkflowResult<T> {
  readonly noticeEvents: readonly VerificationNoticeEvent[];
}

export interface EvidenceWorkflowRepositoryContract {
  readonly decideEvidence: (input: {
    actor: Actor;
    input: EvidenceDecisionInput;
    now: Date;
  }) => EvidenceWorkflowEffect<
    EvidenceWorkflowResult<EvidenceDecisionRepositoryValue | null>
  >;
  readonly defineEvidenceRule: (input: {
    actor: Actor;
    input: EvidenceRuleInput;
    now: Date;
  }) => EvidenceWorkflowEffect<
    EvidenceWorkflowResult<EvidenceRuleCreated | null>
  >;
  readonly evidenceDesk: (input: {
    actor: Actor;
    now: Date;
  }) => EvidenceWorkflowEffect<EvidenceDeskView | null>;
  readonly evidencePreview: (input: {
    actor: Actor;
    now: Date;
    reference: string;
    revision: number;
  }) => EvidenceWorkflowEffect<string | null>;
  readonly evidenceReview: (input: {
    actor: Actor;
    now: Date;
    reference: string;
  }) => EvidenceWorkflowEffect<EvidenceReviewView | null>;
  readonly requestEvidenceCompliance: (input: {
    actor: Actor;
    input: EvidenceComplianceInput;
    now: Date;
  }) => EvidenceWorkflowEffect<
    EvidenceWorkflowResult<EvidenceComplianceResult | null>
  >;
  readonly submitEvidence: (input: {
    actor: Actor;
    input: EvidenceSubmissionInput;
    now: Date;
  }) => EvidenceWorkflowEffect<
    EvidenceWorkflowResult<EvidenceSubmissionResult | null>
  >;
}

export class EvidenceWorkflowRepository extends Context.Service<
  EvidenceWorkflowRepository,
  EvidenceWorkflowRepositoryContract
>()("catalyst-v2/verification/EvidenceWorkflowRepository") {}
