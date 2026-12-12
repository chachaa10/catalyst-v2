import { Effect, Schema } from "effect";

import {
  clearanceDecisions,
  clearanceEvidenceKinds,
  clearanceStatuses,
} from "./domain/lcc-workflow.js";

export const clearanceEvidenceKindSchema = Schema.Literals(
  clearanceEvidenceKinds
);

export const clearanceStatusSchema = Schema.Literals(clearanceStatuses);
export const clearanceDecisionSchema = Schema.Literals(clearanceDecisions);
export const warDecisionSchema = Schema.Literals(["record", "return"]);

export const narrativeDecisionSchema = Schema.Literals(["accept", "return"]);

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
  endsAt: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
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

export const journalEntrySchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(4000)
    )
  ),
  entryDate: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  entryId: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isTrimmed()))
  ),
});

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
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed([]))
  ),
  workDate: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

export const warDraftSchema = Schema.Struct({
  days: Schema.Array(warDaySchema).pipe(
    Schema.check(Schema.isMinLength(1))
  ),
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
    Schema.check(
      Schema.isTrimmed(),
      Schema.isPattern(/^[0-9a-fA-F]{64}$/u)
    )
  ),
  documentId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  weekStart: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
});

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

export type RequestClearancePayload = Schema.Schema.Type<
  typeof requestClearanceSchema
>;

export type DecideClearancePayload = Schema.Schema.Type<
  typeof decideClearanceSchema
>;

export type JournalEntryPayload = Schema.Schema.Type<
  typeof journalEntrySchema
>;

export type WarDraftPayload = Schema.Schema.Type<typeof warDraftSchema>;

export type SubmitSignedWarPayload = Schema.Schema.Type<
  typeof submitSignedWarSchema
>;

export type DecideWarPayload = Schema.Schema.Type<typeof decideWarSchema>;

export type SubmitNarrativePayload = Schema.Schema.Type<
  typeof submitNarrativeSchema
>;

export type DecideNarrativePayload = Schema.Schema.Type<
  typeof decideNarrativeSchema
>;
