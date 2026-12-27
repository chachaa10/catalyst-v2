import { Effect, Schema } from "effect";

import { warAccomplishmentMaxLength } from "./domain/war-report";

const dateOnlyString = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, {
      message: "validation:week_date_invalid",
    })
  )
);

export const warDayEntrySchema = Schema.Struct({
  accomplishments: Schema.String.pipe(
    Schema.check(
      Schema.isMaxLength(warAccomplishmentMaxLength, {
        message: "validation:war_accomplishments_too_long",
      })
    )
  ),
  status: Schema.optional(
    Schema.Literals(["worked", "absent", "no_duty", "day_off"])
  ),
  workDate: dateOnlyString,
});

export const warDraftFormSchema = Schema.Struct({
  days: Schema.Array(warDayEntrySchema).pipe(
    Schema.check(Schema.isMaxLength(7))
  ),
  weekStart: dateOnlyString,
});

export const warSubmitFormSchema = Schema.Struct({
  acknowledgment: Schema.Boolean,
  contentHash: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isPattern(/^[0-9a-f]{64}$/u, {
        message: "validation:war_content_hash_invalid",
      })
    )
  ),
  weekStart: dateOnlyString,
});

export type WarDraftFormPayload = Schema.Schema.Type<typeof warDraftFormSchema>;

export type WarSubmitFormPayload = Schema.Schema.Type<
  typeof warSubmitFormSchema
>;

export const warDaySchema = Schema.Struct({
  accomplishments: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  netMinutes: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(0),
      Schema.isLessThanOrEqualTo(1440)
    )
  ),
  ranges: Schema.Array(
    Schema.Struct({
      endMinute: Schema.NumberFromString.pipe(
        Schema.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(0),
          Schema.isLessThanOrEqualTo(1440)
        )
      ),
      startMinute: Schema.NumberFromString.pipe(
        Schema.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(0),
          Schema.isLessThanOrEqualTo(1440)
        )
      ),
    })
  ).pipe(
    Schema.check(Schema.isMaxLength(4)),
    Schema.withDecodingDefault(Effect.succeed([]))
  ),
  workDate: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const warDraftSchema = Schema.Struct({
  days: Schema.Array(warDaySchema).pipe(Schema.check(Schema.isMinLength(1))),
  department: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(120))
    )
  ),
  supervisorContact: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
  supervisorName: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
  weekStart: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const submitSignedWarSchema = Schema.Struct({
  contentSha256: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isPattern(/^[0-9a-fA-F]{64}$/u))
  ),
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  weekStart: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const warDecisionSchema = Schema.Literals(["record", "return"]);

export const decideWarSchema = Schema.Struct({
  decision: warDecisionSchema,
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  recordedMinutes: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
    )
  ),
  submissionId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type WarDraftPayload = Schema.Schema.Type<typeof warDraftSchema>;

export type SubmitSignedWarPayload = Schema.Schema.Type<
  typeof submitSignedWarSchema
>;

export type DecideWarPayload = Schema.Schema.Type<typeof decideWarSchema>;
