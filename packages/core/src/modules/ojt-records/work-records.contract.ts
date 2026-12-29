import { Schema } from "effect";

import {
  moaProposalDecisionSchema,
  overtimeDecisionSchema,
  requirementSubmissionModes,
} from "./domain/work-eligibility";

const dateOnly = (message: string) =>
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message }),
      Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, { message })
    )
  );

const optionalDateOnly = (message: string) =>
  Schema.optional(dateOnly(message));

const requiredText = (message: string, maxLength: number) =>
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message }),
      Schema.isMaxLength(maxLength, {
        message: `Keep this entry to ${maxLength} characters or fewer.`,
      })
    )
  );

const optionalText = (maxLength: number) =>
  Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMaxLength(maxLength, {
          message: `Keep this entry to ${maxLength} characters or fewer.`,
        })
      )
    )
  );

const reasonText = (message: string) =>
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(5, { message }),
      Schema.isMaxLength(1000, {
        message: "Keep the reason to 1000 characters or fewer.",
      })
    )
  );

const optionalReasonText = Schema.optional(
  Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMaxLength(1000, {
        message: "Keep the reason to 1000 characters or fewer.",
      })
    )
  )
);

const checkboxValue = Schema.Literals(["on", "true", "1"]);

export const confirmMoaCoverageFormSchema = Schema.Struct({
  agreementReference: optionalText(160),
  coveredFrom: dateOnly("Enter the date the coverage starts."),
  coveredUntil: optionalDateOnly("Enter a valid coverage end date."),
  documentId: optionalText(160),
  notes: optionalText(1000),
  notarized: checkboxValue,
  proposalId: optionalText(160),
});

export const createPlacementHoldFormSchema = Schema.Struct({
  endsOn: optionalDateOnly("Enter a valid hold end date."),
  reason: reasonText("Enter a hold reason with five characters or more."),
  source: Schema.Literals(["school", "company"]),
  startsOn: dateOnly("Enter the date the hold starts."),
});

export const releasePlacementHoldFormSchema = Schema.Struct({
  holdId: requiredText("Choose the hold to release.", 160),
  reason: reasonText("Enter a release reason with five characters or more."),
});

export const decideOvertimeFormSchema = Schema.Struct({
  authorizationId: requiredText("Choose the overtime letter to decide.", 160),
  decision: overtimeDecisionSchema,
  reason: optionalReasonText,
});

export const overtimeDenyReasonFormSchema = Schema.Struct({
  reason: reasonText("Enter a denial reason with five characters or more."),
});

export const configureRequirementModeFormSchema = Schema.Struct({
  mode: Schema.Literals(requirementSubmissionModes),
  requirementSlug: requiredText("Choose a requirement.", 160),
});

export const reviewRequirementFormSchema = Schema.Struct({
  decision: Schema.Literals(["approve", "return"]),
  reason: optionalReasonText,
  requirementSlug: requiredText("Choose a requirement.", 160),
});

export const requirementReturnReasonFormSchema = Schema.Struct({
  reason: reasonText("Enter a return reason with five characters or more."),
});

export const recordRequirementReceiptFormSchema = Schema.Struct({
  note: optionalText(1000),
  requirementSlug: requiredText("Choose a requirement.", 160),
});

export const reviewTimeRecordFormSchema = Schema.Struct({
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
  decision: Schema.Literals(["approve", "correct", "return"]),
  reason: optionalReasonText,
  renderedMinutes: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.check(
        Schema.isInt({ message: "Enter rendered minutes as a whole number." }),
        Schema.isGreaterThanOrEqualTo(0, {
          message: "Rendered minutes cannot be negative.",
        }),
        Schema.isLessThanOrEqualTo(1440, {
          message: "Rendered minutes must be one day or less.",
        })
      )
    )
  ),
  slug: requiredText("Choose a time record to review.", 160),
  timeIn: optionalText(40),
  timeOut: optionalText(40),
  workDate: optionalDateOnly("Enter a valid work date."),
});

export const timeRecordReturnReasonFormSchema = Schema.Struct({
  reason: reasonText("Enter a return reason with five characters or more."),
});

export const reviewMoaProposalFormSchema = Schema.Struct({
  decision: moaProposalDecisionSchema,
  proposalSlug: requiredText("Choose an MOA proposal to review.", 160),
  reason: optionalReasonText,
});

export const moaProposalRejectReasonFormSchema = Schema.Struct({
  reason: reasonText("Enter a rejection reason with five characters or more."),
});

export const reopenWarFormSchema = Schema.Struct({
  reason: reasonText("Enter a reopen reason with five characters or more."),
  submissionId: requiredText("Choose a weekly report to reopen.", 160),
});

export const decideWarBatchFormSchema = Schema.Struct({
  decision: Schema.Literals(["record", "return"]),
  reason: optionalReasonText,
  recordedMinutes: Schema.optional(
    Schema.Record(
      Schema.String,
      Schema.NumberFromString.pipe(
        Schema.check(
          Schema.isInt({
            message: "Enter the printed total as whole minutes.",
          }),
          Schema.isGreaterThanOrEqualTo(0, {
            message: "The printed total cannot be negative.",
          })
        )
      )
    )
  ),
  submissionIds: Schema.Array(
    requiredText("Choose at least one weekly report.", 160)
  ).pipe(
    Schema.check(
      Schema.isMinLength(1, {
        message: "Select at least one weekly report to review.",
      })
    )
  ),
});

export const publishAdviserTemplateFormSchema = Schema.Struct({
  instructions: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(10, {
        message: "Enter the instructions with 10 characters or more.",
      }),
      Schema.isMaxLength(2000, {
        message: "Keep the instructions to 2000 characters.",
      })
    )
  ),
  kind: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1, { message: "Choose a school form." })
    )
  ),
  sectionCourseId: requiredText("Choose a section course.", 160),
  variant: Schema.optional(Schema.Literals(["general", "named"])),
});

export type ConfirmMoaCoverageForm = Schema.Schema.Type<
  typeof confirmMoaCoverageFormSchema
>;

export type CreatePlacementHoldForm = Schema.Schema.Type<
  typeof createPlacementHoldFormSchema
>;

export type ReleasePlacementHoldForm = Schema.Schema.Type<
  typeof releasePlacementHoldFormSchema
>;

export type DecideOvertimeForm = Schema.Schema.Type<
  typeof decideOvertimeFormSchema
>;

export type ConfigureRequirementModeForm = Schema.Schema.Type<
  typeof configureRequirementModeFormSchema
>;

export type ReviewRequirementForm = Schema.Schema.Type<
  typeof reviewRequirementFormSchema
>;

export type RecordRequirementReceiptForm = Schema.Schema.Type<
  typeof recordRequirementReceiptFormSchema
>;

export type ReviewTimeRecordForm = Schema.Schema.Type<
  typeof reviewTimeRecordFormSchema
>;

export type ReviewMoaProposalForm = Schema.Schema.Type<
  typeof reviewMoaProposalFormSchema
>;

export type ReopenWarForm = Schema.Schema.Type<typeof reopenWarFormSchema>;

export type DecideWarBatchForm = Schema.Schema.Type<
  typeof decideWarBatchFormSchema
>;

export type PublishAdviserTemplateForm = Schema.Schema.Type<
  typeof publishAdviserTemplateFormSchema
>;

export const certificateReceiptFormSchema = Schema.Struct({
  certifiedHours: Schema.NumberFromString.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThan(0),
      Schema.isLessThanOrEqualTo(2_147_483_647)
    )
  ),
  physicalReceipt: Schema.Literal("yes"),
});

export const workPageSchema = Schema.NumberFromString.pipe(
  Schema.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(1),
    Schema.isLessThanOrEqualTo(1_000_000)
  )
);

export const pefActionSchema = Schema.Struct({
  version: Schema.String,
  kind: Schema.Literals(["sign", "upload", "return", "score"]),
});

export const pefRatingSchema = Schema.Struct({
  score: Schema.NumberFromString.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(0),
    Schema.isLessThanOrEqualTo(100)
  ),
  signed: Schema.Literal("yes"),
});

export const pefStepSchema = Schema.Literals([
  "pending",
  "sign",
  "upload",
  "return",
  "score",
]);

export type PefStep = typeof pefStepSchema.Type;

export const completionDecisionSchema = Schema.Literals(["ledger", "complete"]);

export const narrativeSelectionSchema = Schema.Array(
  Schema.NonEmptyString
).check(Schema.isMinLength(1), Schema.isMaxLength(100));
