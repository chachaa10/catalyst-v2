import { Effect, Schema } from "effect";

import { explanationMaxLength, maxTimeIntervals } from "./domain/time-record";

const explanationSchema = Schema.optional(
  Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(explanationMaxLength, {
        message: "validation:explanation_too_long",
      })
    )
  )
);

export const timeIntervalSchema = Schema.Struct({
  end: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "validation:end_time_required" })
    )
  ),
  start: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "validation:start_time_required" })
    )
  ),
});

export const timeEntrySchema = Schema.Struct({
  breakMinutes: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.check(
        Schema.isInt({ message: "validation:break_minutes_integer" }),
        Schema.isGreaterThanOrEqualTo(0, {
          message: "validation:break_minutes_negative",
        }),
        Schema.isLessThanOrEqualTo(1440, {
          message: "validation:break_minutes_too_long",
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
        message: "validation:time_intervals_too_many",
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
        message: "validation:work_date_invalid",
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
