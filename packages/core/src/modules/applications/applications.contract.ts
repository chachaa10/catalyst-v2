import { Effect, Schema } from "effect";

import {
  applicationOutcomes,
  applicationStatuses,
  coverNoteMaxLength,
  employerBulkReviewStatuses,
  interviewModes,
  offerStatuses,
  reasonMaxLength,
  reasonMinLength,
} from "./domain/application-policy.js";

export const applicationStatusSchema = Schema.Literals(applicationStatuses);
export const applicationOutcomeSchema = Schema.Literals(applicationOutcomes);

export const employerBulkReviewStatusSchema = Schema.Literals(
  employerBulkReviewStatuses
);

export const offerStatusSchema = Schema.Literals(offerStatuses);
export const interviewModeSchema = Schema.Literals(interviewModes);

export const applySchema = Schema.Struct({
  branchId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  consent: Schema.Literal(true),
  coverNote: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(coverNoteMaxLength)))
  ),
  endorsementDocumentId: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMinLength(1),
        Schema.isMaxLength(160)
      )
    )
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  requirementFiles: Schema.optional(
    Schema.Record(Schema.String, Schema.String)
  ),
  resumeDocumentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  sharingAcknowledged: Schema.Literal(true),
});

export const saveApplicationDraftSchema = Schema.Struct({
  branchId: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
  coverNote: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(coverNoteMaxLength)))
  ),
  endorsementDocumentId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(160)))
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  requirementFiles: Schema.optional(
    Schema.Record(Schema.String, Schema.String)
  ),
  resumeDocumentId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(160)))
  ),
  step: Schema.Literals([1, 2, 3]),
});

export const discardApplicationDraftSchema = Schema.Struct({
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const uploadApplyDocumentSchema = Schema.Struct({
  documentType: Schema.Literals(["other", "resume", "endorsement_letter"]),
});

export const withdrawApplicationSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
});

export const reviewApplicationSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  note: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  status: applicationStatusSchema,
});

export const scheduleInterviewSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  durationMinutes: Schema.optional(
    Schema.Number.pipe(
      Schema.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(5),
        Schema.isLessThanOrEqualTo(480)
      )
    )
  ),
  instructions: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  location: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(300))
    )
  ),
  mode: interviewModeSchema,
  notes: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  phoneContact: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMaxLength(80)))
  ),
  scheduledAt: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  title: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
  videoLink: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500))
    )
  ),
});

export const changeInterviewSchema = Schema.Struct({
  durationMinutes: Schema.optional(
    Schema.Number.pipe(
      Schema.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(5),
        Schema.isLessThanOrEqualTo(480)
      )
    )
  ),
  instructions: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  interviewId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  location: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(300))
    )
  ),
  mode: Schema.optional(interviewModeSchema),
  phoneContact: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMaxLength(80)))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
  scheduledAt: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  title: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
  videoLink: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500))
    )
  ),
});

export const cancelInterviewSchema = Schema.Struct({
  interviewId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
});

export const approveInterviewRescheduleSchema = Schema.Struct({
  durationMinutes: Schema.optional(
    Schema.Number.pipe(
      Schema.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(5),
        Schema.isLessThanOrEqualTo(480)
      )
    )
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  scheduledAt: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const proposeInterviewAlternativeSchema = Schema.Struct({
  durationMinutes: Schema.optional(
    Schema.Number.pipe(
      Schema.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(5),
        Schema.isLessThanOrEqualTo(480)
      )
    )
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  scheduledAt: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const declineInterviewRescheduleSchema = Schema.Struct({
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const respondInterviewAlternativeSchema = Schema.Struct({
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  response: Schema.Literals(["accept", "decline"]),
});

export const recordInterviewAttendanceSchema = Schema.Struct({
  interviewId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  note: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  outcome: Schema.Literals(["completed", "absent"]),
});

const optionalTrimmedString = (maxLength: number) =>
  Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(maxLength))
    )
  );

const offerTermsFields = {
  branchId: optionalTrimmedString(160),
  companyPdfDocumentId: optionalTrimmedString(160),
  senderNote: optionalTrimmedString(1000),
};

export const sendOfferSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  ...offerTermsFields,
  responseDeadline: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const reissueOfferSchema = Schema.Struct({
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  ...offerTermsFields,
  responseDeadline: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const requestOfferExtensionSchema = Schema.Struct({
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  requestedUntil: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const decideOfferExtensionSchema = Schema.Struct({
  approvedDeadline: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  decision: Schema.Literals(["approve", "deny"]),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  requestId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const withdrawOfferSchema = Schema.Struct({
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
});

export const respondOfferSchema = Schema.Struct({
  acknowledged: Schema.optional(Schema.Literal(true)),
  alternateBranchAcknowledged: Schema.optional(Schema.Literal(true)),
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(reasonMaxLength)))
  ),
  response: Schema.Literals(["accept", "decline"]),
});

export const confirmInterviewSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  interviewId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const requestInterviewRescheduleSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  interviewId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  proposedDurationMinutes: Schema.optional(
    Schema.Number.pipe(
      Schema.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(5),
        Schema.isLessThanOrEqualTo(480)
      )
    )
  ),
  proposedStartsAt: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(reasonMinLength),
      Schema.isMaxLength(reasonMaxLength)
    )
  ),
});

export const compareOffersSchema = Schema.Struct({
  offerIds: Schema.Array(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const expireOffersSchema = Schema.Struct({
  now: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
});

export const compareApplicationsSchema = Schema.Struct({
  applicationIds: Schema.Array(
    Schema.String.pipe(Schema.check(Schema.isTrimmed(), Schema.isMinLength(1)))
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const bulkReviewApplicationItemSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  expectedOutcome: Schema.optional(applicationOutcomeSchema),
  expectedRecordVersion: Schema.optional(
    Schema.Number.pipe(Schema.check(Schema.isInt()))
  ),
});

export const bulkReviewApplicationsSchema = Schema.Struct({
  applicationIds: Schema.optional(
    Schema.Array(
      Schema.String.pipe(
        Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
      )
    )
  ),
  applications: Schema.optional(Schema.Array(bulkReviewApplicationItemSchema)),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  status: employerBulkReviewStatusSchema,
});

export const applicationDocumentSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const applicationListQuerySchema = Schema.Struct({
  branchId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(160)))
  ),
  outcome: Schema.optional(applicationOutcomeSchema),
  postingId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(160)))
  ),
  read: Schema.optional(Schema.Literals(["read", "unread"])),
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(applicationStatusSchema),
});

export type ApplyPayload = Schema.Schema.Type<typeof applySchema>;

export type SaveApplicationDraftPayload = Schema.Schema.Type<
  typeof saveApplicationDraftSchema
>;

export type DiscardApplicationDraftPayload = Schema.Schema.Type<
  typeof discardApplicationDraftSchema
>;

export type UploadApplyDocumentPayload = Schema.Schema.Type<
  typeof uploadApplyDocumentSchema
>;

export type ReviewApplicationPayload = Schema.Schema.Type<
  typeof reviewApplicationSchema
>;

export type ScheduleInterviewPayload = Schema.Schema.Type<
  typeof scheduleInterviewSchema
>;

export type SendOfferPayload = Schema.Schema.Type<typeof sendOfferSchema>;

export type ReissueOfferPayload = Schema.Schema.Type<typeof reissueOfferSchema>;

export type RequestOfferExtensionPayload = Schema.Schema.Type<
  typeof requestOfferExtensionSchema
>;

export type DecideOfferExtensionPayload = Schema.Schema.Type<
  typeof decideOfferExtensionSchema
>;

export type WithdrawOfferPayload = Schema.Schema.Type<
  typeof withdrawOfferSchema
>;

export type RespondOfferPayload = Schema.Schema.Type<typeof respondOfferSchema>;

export type ConfirmInterviewPayload = Schema.Schema.Type<
  typeof confirmInterviewSchema
>;

export type RequestInterviewReschedulePayload = Schema.Schema.Type<
  typeof requestInterviewRescheduleSchema
>;

export type CompareOffersPayload = Schema.Schema.Type<
  typeof compareOffersSchema
>;

export type ApplicationListQuery = Schema.Schema.Type<
  typeof applicationListQuerySchema
>;

export type ExpireOffersPayload = Schema.Schema.Type<typeof expireOffersSchema>;

export type CompareApplicationsPayload = Schema.Schema.Type<
  typeof compareApplicationsSchema
>;

export type BulkReviewApplicationsPayload = Schema.Schema.Type<
  typeof bulkReviewApplicationsSchema
>;

export type ApplicationDocumentPayload = Schema.Schema.Type<
  typeof applicationDocumentSchema
>;

export type ChangeInterviewPayload = Schema.Schema.Type<
  typeof changeInterviewSchema
>;

export type CancelInterviewPayload = Schema.Schema.Type<
  typeof cancelInterviewSchema
>;

export type ApproveInterviewReschedulePayload = Schema.Schema.Type<
  typeof approveInterviewRescheduleSchema
>;

export type ProposeInterviewAlternativePayload = Schema.Schema.Type<
  typeof proposeInterviewAlternativeSchema
>;

export type DeclineInterviewReschedulePayload = Schema.Schema.Type<
  typeof declineInterviewRescheduleSchema
>;

export type RespondInterviewAlternativePayload = Schema.Schema.Type<
  typeof respondInterviewAlternativeSchema
>;

export type RecordInterviewAttendancePayload = Schema.Schema.Type<
  typeof recordInterviewAttendanceSchema
>;
