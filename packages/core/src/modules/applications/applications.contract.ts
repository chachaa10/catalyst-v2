import { Effect, Schema } from "effect";

import {
  applicationStatuses,
  interviewModes,
  offerStatuses,
  reasonMaxLength,
  reasonMinLength,
} from "./domain/application-policy.js";

export const applicationStatusSchema = Schema.Literals(applicationStatuses);
export const offerStatusSchema = Schema.Literals(offerStatuses);
export const interviewModeSchema = Schema.Literals(interviewModes);

export const applySchema = Schema.Struct({
  consent: Schema.Literal(true),
  endorsementDocumentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  resumeDocumentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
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
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  response: Schema.Literals(["accept", "decline"]),
});

export const expireOffersSchema = Schema.Struct({
  now: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
    )
  ),
});

export const applicationListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(applicationStatusSchema),
});

export type ApplyPayload = Schema.Schema.Type<typeof applySchema>;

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

export type RespondOfferPayload = Schema.Schema.Type<
  typeof respondOfferSchema
>;

export type ApplicationListQuery = Schema.Schema.Type<
  typeof applicationListQuerySchema
>;

export type ExpireOffersPayload = Schema.Schema.Type<
  typeof expireOffersSchema
>;
