import { Effect, Schema } from "effect";

import {
  postingDescriptionMinLength,
  postingSlotLimit,
  postingStatuses,
  postingTitleMinLength,
  workModes,
} from "./domain/posting-policy.js";

export const postingStatusSchema = Schema.Literals(postingStatuses);
export const workModeSchema = Schema.Literals(workModes);

export const postingFormSchema = Schema.Struct({
  applicationDeadline: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  conditions: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(null))
  ),
  description: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(postingDescriptionMinLength),
      Schema.isMaxLength(4000)
    )
  ),
  endsAt: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  location: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(160)
    )
  ),
  programId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  slots: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(postingSlotLimit)
    )
  ),
  startsAt: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  title: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(postingTitleMinLength),
      Schema.isMaxLength(140)
    )
  ),
  workMode: workModeSchema,
});

export const closePostingSchema = Schema.Struct({
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(5),
      Schema.isMaxLength(500)
    )
  ),
});

export const postingIdSchema = Schema.Struct({
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const postingListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(postingStatusSchema),
});

export type PostingFormPayload = Schema.Schema.Type<
  typeof postingFormSchema
>;

export type ClosePostingPayload = Schema.Schema.Type<
  typeof closePostingSchema
>;

export type PostingListQuery = Schema.Schema.Type<
  typeof postingListQuerySchema
>;
