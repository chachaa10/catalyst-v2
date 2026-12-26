import { Effect, Schema } from "effect";

import {
  applicationStatuses,
  coverNoteMaxLength,
  interviewModes,
  offerStatuses,
  reasonMaxLength,
  reasonMinLength,
} from "./domain/application-policy.js";

export const applicationStatusSchema = Schema.Literals(applicationStatuses);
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
    Schema.String.pipe(Schema.check(Schema.isMaxLength(160)))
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
  mode: interviewModeSchema,
  notes: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(reasonMaxLength))
    )
  ),
  scheduledAt: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const sendOfferSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  responseDeadline: Schema.String.pipe(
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
});

export const requestInterviewRescheduleSchema = Schema.Struct({
  applicationId: Schema.String.pipe(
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

export const applicationListQuerySchema = Schema.Struct({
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
