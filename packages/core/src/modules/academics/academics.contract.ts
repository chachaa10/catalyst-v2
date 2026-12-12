import { Effect, Schema } from "effect";

export const termStates = ["planned", "active", "closed"] as const;

export type TermState = (typeof termStates)[number];

export const termStateSchema = Schema.Literals(termStates);

export const createTermSchema = Schema.Struct({
  code: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(32)
    )
  ),
  endsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  name: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  startsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  state: termStateSchema.pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("planned"))
  ),
});

export type CreateTermPayload = Schema.Schema.Type<typeof createTermSchema>;

export const setTermStateSchema = Schema.Struct({
  note: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  state: termStateSchema,
});

export type SetTermStatePayload = Schema.Schema.Type<
  typeof setTermStateSchema
>;

export const updateTermSchema = Schema.Struct({
  code: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(32)
    )
  ),
  endsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  name: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  startsAt: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export type UpdateTermPayload = Schema.Schema.Type<typeof updateTermSchema>;

const sectionCodeSchema = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(32),
    Schema.isPattern(/^[A-Za-z]+\d[A-Za-z]$/u)
  )
);

export const updateSectionSchema = Schema.Struct({
  code: sectionCodeSchema,
});

export type UpdateSectionPayload = Schema.Schema.Type<
  typeof updateSectionSchema
>;

export const archiveRecordSchema = Schema.Struct({
  reason: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(500)
    )
  ),
});

export const restoreRecordSchema = Schema.Struct({
  reason: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("Restored by an admin."))
  ),
});

export const createSectionSchema = Schema.Struct({
  code: sectionCodeSchema,
  programCode: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  termCode: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type CreateSectionPayload = Schema.Schema.Type<
  typeof createSectionSchema
>;

export const createSectionCourseSchema = Schema.Struct({
  adviserId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  courseCode: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  sectionId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type CreateSectionCoursePayload = Schema.Schema.Type<
  typeof createSectionCourseSchema
>;

export const assignSectionCourseSchema = Schema.Struct({
  sectionCourseId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type AssignSectionCoursePayload = Schema.Schema.Type<
  typeof assignSectionCourseSchema
>;

export const reassignAdviserSchema = Schema.Struct({
  adviserId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  reason: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
});

export type ReassignAdviserPayload = Schema.Schema.Type<
  typeof reassignAdviserSchema
>;

export const bulkReassignAdvisersSchema = Schema.Struct({
  adviserId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  ids: Schema.Array(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
    )
  ).pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(200))
  ),
  reason: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(500)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
});

export type BulkReassignAdvisersPayload = Schema.Schema.Type<
  typeof bulkReassignAdvisersSchema
>;

export const setProgramHoursTargetSchema = Schema.Struct({
  id: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  minutes: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(100_000)
    )
  ),
});

export const setProgramOjtStartSchema = Schema.Struct({
  ojtStartYear: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(3),
      Schema.isLessThanOrEqualTo(4)
    )
  ),
});

export type SetProgramOjtStartPayload = Schema.Schema.Type<
  typeof setProgramOjtStartSchema
>;

export type SetProgramHoursTargetPayload = Schema.Schema.Type<
  typeof setProgramHoursTargetSchema
>;

export const updateCourseHoursSchema = Schema.Struct({
  hours: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(1000)
    )
  ),
});

export type UpdateCourseHoursPayload = Schema.Schema.Type<
  typeof updateCourseHoursSchema
>;

export const addHolidaySchema = Schema.Struct({
  date: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u))
  ),
  name: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  termId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type AddHolidayPayload = Schema.Schema.Type<
  typeof addHolidaySchema
>;

export const removeHolidaySchema = Schema.Struct({
  id: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export type RemoveHolidayPayload = Schema.Schema.Type<
  typeof removeHolidaySchema
>;
