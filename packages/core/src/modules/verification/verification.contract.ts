import { Effect, Schema } from "effect";

import { authorityFieldValues } from "./domain/authority-policy.js";
import {
  recruitmentDecisions,
  recruitmentEvidenceLimit,
  recruitmentReasonMaxLength,
  recruitmentReasonMinLength,
  recruitmentReviewKinds,
  recruitmentSubmissionStatuses,
} from "./domain/recruitment-review.js";

export const verificationStatusSchema = Schema.Literals([
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
]);

export const caseListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(verificationStatusSchema),
});

export const assignCaseSchema = Schema.Struct({
  company_managerId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  caseId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const reassignCaseSchema = Schema.Struct({
  company_managerId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  caseId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(2000))
  ),
});

export const reopenCaseSchema = Schema.Struct({
  caseId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(2000))
  ),
});

export type CaseListQuery = Schema.Schema.Type<typeof caseListQuerySchema>;

export type AssignCaseInput = Schema.Schema.Type<typeof assignCaseSchema>;

export type ReassignCaseInput = Schema.Schema.Type<typeof reassignCaseSchema>;

export type ReopenCaseInput = Schema.Schema.Type<typeof reopenCaseSchema>;

export const recruitmentReviewKindSchema = Schema.Literals(
  recruitmentReviewKinds
);

export const recruitmentSubmissionStatusSchema = Schema.Literals(
  recruitmentSubmissionStatuses
);

export const recruitmentDecisionSchema = Schema.Literals(recruitmentDecisions);

const documentIdsSchema = Schema.Array(
  Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
).pipe(
  Schema.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(recruitmentEvidenceLimit)
  )
);

export const submitCompanyRegistrationSchema = Schema.Struct({
  companyName: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(200))
    )
  ),
  documentIds: documentIdsSchema,
  registrationNumber: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMaxLength(80)))
  ),
});

export const submitRepresentativeEvidenceSchema = Schema.Struct({
  documentIds: documentIdsSchema,
});

export const claimReviewRequestSchema = Schema.Struct({
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const assignReviewRequestSchema = Schema.Struct({
  company_managerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const decideReviewRequestSchema = Schema.Struct({
  decision: recruitmentDecisionSchema,
  decisionItem: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMaxLength(80)))
  ),
  expectedRevision: Schema.NumberFromString.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThan(0))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(recruitmentReasonMinLength),
      Schema.isMaxLength(recruitmentReasonMaxLength)
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const declareReviewConflictSchema = Schema.Struct({
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const reviewRequestQuerySchema = Schema.Struct({
  openOnly: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(true))
  ),
});

export const resolveDuplicateSchema = Schema.Struct({
  candidateCompanyId: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^\d{1,18}$/u))
  ),
  reason: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(2000)))
  ),
  reference: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  status: Schema.Literals(["confirmed", "dismissed"]),
});

export type SubmitCompanyRegistrationPayload = Schema.Schema.Type<
  typeof submitCompanyRegistrationSchema
>;

export type SubmitRepresentativeEvidencePayload = Schema.Schema.Type<
  typeof submitRepresentativeEvidenceSchema
>;

export type AssignReviewRequestPayload = Schema.Schema.Type<
  typeof assignReviewRequestSchema
>;

export type DecideReviewRequestPayload = Schema.Schema.Type<
  typeof decideReviewRequestSchema
>;

export type ReviewRequestQuery = Schema.Schema.Type<
  typeof reviewRequestQuerySchema
>;

export type ResolveDuplicateInput = Schema.Schema.Type<
  typeof resolveDuplicateSchema
>;

export const authorityFieldSchema = Schema.Literals(authorityFieldValues);

export const authorityEmailVerificationSchema = Schema.Struct({
  address: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(254),
      Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)
    )
  ),
});

export const authorityRequestSchema = Schema.Struct({
  company: Schema.NonEmptyString,
  evidence: Schema.String.pipe(Schema.check(Schema.isMaxLength(1_600_000))),
  field: authorityFieldSchema,
  proof: Schema.optional(Schema.String),
  reason: Schema.String.pipe(Schema.check(Schema.isMaxLength(1000))),
  value: Schema.String.pipe(Schema.check(Schema.isMaxLength(500))),
});

export const authorityDecisionSchema = Schema.Struct({
  category: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(80)))
  ),
  decision: Schema.Literals(["approve", "reject"]),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(1000)
    )
  ),
  reference: Schema.NonEmptyString,
});

export type AuthorityEmailVerificationInput = Schema.Schema.Type<
  typeof authorityEmailVerificationSchema
>;

export type AuthorityRequestInput = Schema.Schema.Type<
  typeof authorityRequestSchema
>;

export type AuthorityDecisionInput = Schema.Schema.Type<
  typeof authorityDecisionSchema
>;
