import { Effect, Schema } from "effect";

import {
  postingDescriptionMinLength,
  postingReviewNoteMaxLength,
  postingSlotLimit,
  postingStatuses,
  postingTakedownCategories,
  postingTakedownExplanationMaxLength,
  postingTakedownExplanationMinLength,
  postingTitleMinLength,
  workModes,
} from "./domain/posting-policy.js";

export const postingStatusSchema = Schema.Literals(postingStatuses);

export const postingTakedownCategorySchema = Schema.Literals(
  postingTakedownCategories
);

export const workModeSchema = Schema.Literals(workModes);

export const postingFormSchema = Schema.Struct({
  applicationDeadline: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  conditions: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ).pipe(Schema.withDecodingDefault(Effect.succeed(null))),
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

export const postingIntakeTargetSchema = Schema.Struct({
  branchId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isPattern(/^[1-9][0-9]*$/u)))
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const closePostingSchema = Schema.Struct({
  ...postingIntakeTargetSchema.fields,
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

export const archivePostingSchema = Schema.Struct({
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500))
    )
  ),
});

export const takeDownPostingSchema = Schema.Struct({
  category: postingTakedownCategorySchema,
  explanation: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(postingTakedownExplanationMinLength),
      Schema.isMaxLength(postingTakedownExplanationMaxLength)
    )
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const requestPostingRepublishReviewSchema = Schema.Struct({
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const reviewPostingRepublishSchema = Schema.Struct({
  decision: Schema.Literals(["approve", "return"]),
  note: Schema.optional(
    Schema.NullOr(
      Schema.String.pipe(
        Schema.check(Schema.isMaxLength(postingReviewNoteMaxLength))
      )
    )
  ),
  postingId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const postingListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(postingStatusSchema),
});

export type PostingFormPayload = Schema.Schema.Type<typeof postingFormSchema>;

export type ClosePostingPayload = Schema.Schema.Type<typeof closePostingSchema>;

export type ArchivePostingPayload = Schema.Schema.Type<
  typeof archivePostingSchema
>;

export type TakeDownPostingPayload = Schema.Schema.Type<
  typeof takeDownPostingSchema
>;

export type RequestPostingRepublishReviewPayload = Schema.Schema.Type<
  typeof requestPostingRepublishReviewSchema
>;

export type ReviewPostingRepublishPayload = Schema.Schema.Type<
  typeof reviewPostingRepublishSchema
>;

export type PostingListQuery = Schema.Schema.Type<
  typeof postingListQuerySchema
>;
