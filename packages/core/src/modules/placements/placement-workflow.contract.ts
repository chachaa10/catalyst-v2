import { Effect, Schema } from "effect";

import {
  clearanceDecisions,
  clearanceEvidenceKinds,
  clearanceStatuses,
} from "./domain/lcc-workflow";

export const clearanceEvidenceKindSchema = Schema.Literals(
  clearanceEvidenceKinds
);

export const clearanceStatusSchema = Schema.Literals(clearanceStatuses);
export const clearanceDecisionSchema = Schema.Literals(clearanceDecisions);

export const clearanceEvidenceSchema = Schema.Struct({
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  kind: clearanceEvidenceKindSchema,
});

export const requestClearanceSchema = Schema.Struct({
  applicationId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  evidence: Schema.Array(clearanceEvidenceSchema).pipe(
    Schema.check(Schema.isMaxLength(6)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed([]))
  ),
  outsideCompanyAddress: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(200))
    )
  ),
  outsideCompanyName: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(200))
    )
  ),
});

export const decideClearanceSchema = Schema.Struct({
  clearanceId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  decision: clearanceDecisionSchema,
  endsAt: Schema.optional(Schema.String.pipe(Schema.check(Schema.isTrimmed()))),
  expectedRevision: Schema.NumberFromString.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1))
  ),
  reason: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(2000))
    )
  ),
  startsAt: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
  supervisorName: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(160))
    )
  ),
});

export type RequestClearancePayload = Schema.Schema.Type<
  typeof requestClearanceSchema
>;

export type DecideClearancePayload = Schema.Schema.Type<
  typeof decideClearanceSchema
>;
