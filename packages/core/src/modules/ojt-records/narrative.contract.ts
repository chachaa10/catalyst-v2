import { Schema } from "effect";

export const narrativeDecisionSchema = Schema.Literals(["accept", "return"]);

export const submitNarrativeSchema = Schema.Struct({
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  placementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const decideNarrativeSchema = Schema.Struct({
  decision: narrativeDecisionSchema,
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  submissionId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const placementProgressSchema = Schema.Struct({
  placementId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type SubmitNarrativePayload = Schema.Schema.Type<
  typeof submitNarrativeSchema
>;

export type DecideNarrativePayload = Schema.Schema.Type<
  typeof decideNarrativeSchema
>;
