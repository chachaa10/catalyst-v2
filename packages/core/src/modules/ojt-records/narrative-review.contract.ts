import { Schema } from "effect";

export const narrativeReviewSchema = Schema.Struct({
  action: Schema.Literals([
    "disabled",
    "optional",
    "required",
    "record",
    "approve",
    "revise",
    "accept",
    "return",
  ]),
  physicalRevision: Schema.NumberFromString.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(0)
  ),
  revision: Schema.NumberFromString.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
  ),
  section: Schema.String.pipe(Schema.check(Schema.isMaxLength(120))),
  feedback: Schema.String.pipe(Schema.check(Schema.isMaxLength(2000))),
  comments: Schema.String.pipe(Schema.check(Schema.isMaxLength(1000))),
});
