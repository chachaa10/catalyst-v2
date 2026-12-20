import { Effect, Schema } from "effect";

import { explanationMaxLength, maxTimeIntervals } from "./domain/time-record";

const explanationSchema = Schema.optional(
  Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(explanationMaxLength, {
        message: `Keep the explanation to ${explanationMaxLength} characters or fewer.`,
      })
    )
  )
);

export const timeIntervalSchema = Schema.Struct({
  end: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "Enter an end time." })
    )
  ),
  start: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "Enter a start time." })
    )
  ),
});

export const timeEntrySchema = Schema.Struct({
  breakMinutes: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.check(
        Schema.isInt({ message: "Enter break minutes as a whole number." }),
        Schema.isGreaterThanOrEqualTo(0, {
          message: "Break minutes cannot be negative.",
        }),
        Schema.isLessThanOrEqualTo(1440, {
          message: "Break minutes must be one day or less.",
        })
      )
    )
  ),
  endTime: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  entryId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  excessExplanation: explanationSchema,
  intervals: Schema.Array(timeIntervalSchema).pipe(
    Schema.check(
      Schema.isMaxLength(maxTimeIntervals, {
        message: `Use up to ${maxTimeIntervals} work intervals.`,
      })
    ),
    Schema.withDecodingDefault(Effect.succeed([]))
  ),
  mode: Schema.Literals(["simple", "intervals"]),
  offScheduleExplanation: explanationSchema,
  startTime: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  workDate: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, {
        message: "Enter a valid work date.",
      })
    )
  ),
});

export const timeRecordActionSchema = Schema.Struct({
  date: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
  slug: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  week: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
});

export type TimeEntryPayload = Schema.Schema.Type<typeof timeEntrySchema>;

export type TimeRecordActionPayload = Schema.Schema.Type<
  typeof timeRecordActionSchema
>;
