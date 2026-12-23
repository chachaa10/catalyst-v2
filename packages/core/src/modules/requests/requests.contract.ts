import { Schema } from "effect";

const longText = Schema.String.pipe(Schema.check(Schema.isMaxLength(4000)));

export const placementRequestFormSchema = Schema.Struct({
  acknowledgment: Schema.Boolean,
  category: Schema.String.pipe(Schema.check(Schema.isMaxLength(80))),
  effectiveDate: Schema.String.pipe(Schema.check(Schema.isMaxLength(20))),
  reason: longText,
  replacementReadiness: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(80))
  ),
  requestType: Schema.String.pipe(Schema.check(Schema.isMaxLength(80))),
});

export type PlacementRequestFormPayload = Schema.Schema.Type<
  typeof placementRequestFormSchema
>;

export const correctionRequestFormSchema = Schema.Struct({
  birthday: Schema.String.pipe(Schema.check(Schema.isMaxLength(40))),
  email: Schema.String.pipe(Schema.check(Schema.isMaxLength(400))),
  employeeId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(100)))
  ),
  extensionName: Schema.String.pipe(Schema.check(Schema.isMaxLength(100))),
  gender: Schema.String.pipe(Schema.check(Schema.isMaxLength(100))),
  givenName: Schema.String.pipe(Schema.check(Schema.isMaxLength(400))),
  middleName: Schema.String.pipe(Schema.check(Schema.isMaxLength(400))),
  reason: longText,
  studentId: Schema.String.pipe(Schema.check(Schema.isMaxLength(40))),
  surname: Schema.String.pipe(Schema.check(Schema.isMaxLength(400))),
});

export type CorrectionRequestFormPayload = Schema.Schema.Type<
  typeof correctionRequestFormSchema
>;

export const concernFormSchema = Schema.Struct({
  acknowledgment: Schema.Boolean,
  companyId: Schema.String.pipe(Schema.check(Schema.isMaxLength(80))),
  details: longText,
  subject: Schema.String.pipe(Schema.check(Schema.isMaxLength(400))),
});

export type ConcernFormPayload = Schema.Schema.Type<typeof concernFormSchema>;

export const withdrawRequestSchema = Schema.Struct({
  returnTo: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(200)))
  ),
});

export type WithdrawRequestPayload = Schema.Schema.Type<
  typeof withdrawRequestSchema
>;
