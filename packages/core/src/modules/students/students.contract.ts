import { Effect, Schema } from "effect";

import { dataRequestTypes, studentIdPattern } from "./domain/students.js";

export {
  csvColumns,
  studentIdPattern,
  studentYearLevels,
} from "./domain/students.js";

export type {
  ImportPreview,
  ImportRowResult,
  ImportRowStatus,
} from "./domain/students.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const emailSchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isPattern(emailPattern))
);

export const studentFormSchema = Schema.Struct({
  email: emailSchema,
  extensionName: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(32)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  firstName: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(80)
    )
  ),
  middleName: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(80)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  programId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  sectionCourseId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  studentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isPattern(studentIdPattern))
  ),
  surname: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(80)
    )
  ),
  yearLevel: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(6)
    )
  ),
});

export const importCsvSchema = Schema.Struct({
  csv: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
});

export const previewRowSchema = Schema.Struct({
  errors: Schema.Array(Schema.String),
  line: Schema.Finite,
  status: Schema.Literals(["created", "updated", "failed", "skipped"]),
  studentId: Schema.String,
});

export const dataRequestSchema = Schema.Struct({
  details: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(10),
      Schema.isMaxLength(2000)
    )
  ),
  type: Schema.Literals(dataRequestTypes),
});

export type StudentFormPayload = Schema.Schema.Type<
  typeof studentFormSchema
>;

export type ImportCsvPayload = Schema.Schema.Type<typeof importCsvSchema>;

export type PreviewRow = Schema.Schema.Type<typeof previewRowSchema>;

export type DataRequestPayload = Schema.Schema.Type<typeof dataRequestSchema>;
