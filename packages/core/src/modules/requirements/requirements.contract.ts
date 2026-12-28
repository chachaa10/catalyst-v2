import { requirementSubmissionModes } from "@core/shared/requirement-mode";
import { Effect, Schema } from "effect";

export const requirementSubmissionModeSchema = Schema.Literals(
  requirementSubmissionModes
);

export const requirementSlugSchema = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(160)
  )
);

export const requirementVersionSchema = Schema.NumberFromString.pipe(
  Schema.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(1),
    Schema.isLessThanOrEqualTo(10_000)
  )
);

export const saveRequirementDraftFormSchema = Schema.Struct({
  notes: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(1000)),
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  requirementSlug: requirementSlugSchema,
});

export const requirementDocumentIdSchema = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(160)
  )
);

export const discardRequirementUploadSchema = Schema.Struct({
  documentId: requirementDocumentIdSchema,
  requirementSlug: requirementSlugSchema,
});

export type DiscardRequirementUploadForm =
  typeof discardRequirementUploadSchema.Type;

export const requirementSlugFormSchema = Schema.Struct({
  requirementSlug: requirementSlugSchema,
});

export const requirementTemplateParamsSchema = Schema.Struct({
  requirement: requirementSlugSchema,
  version: requirementVersionSchema,
});

export type SaveRequirementDraftForm =
  typeof saveRequirementDraftFormSchema.Type;

export type RequirementSlugForm = typeof requirementSlugFormSchema.Type;

export type RequirementTemplateParams =
  typeof requirementTemplateParamsSchema.Type;
