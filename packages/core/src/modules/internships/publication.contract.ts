import { Schema } from "effect";

import { allowanceCategories } from "./domain/publication";

const text = (max: number) => Schema.Trimmed.check(Schema.isMaxLength(max));

export const allowanceCategorySchema = Schema.Literals(allowanceCategories);

export const publicationDraftSchema = Schema.Struct({
  allowanceCategory: Schema.NullOr(allowanceCategorySchema),
  allowReapply: Schema.Boolean,
  applicationRequirements: Schema.optional(
    Schema.Array(text(160)).check(Schema.isMaxLength(50))
  ),
  branches: Schema.Array(
    Schema.Struct({
      locationId: Schema.String.check(Schema.isPattern(/^[1-9]\d{0,18}$/u)),
      target: Schema.NumberFromString.check(
        Schema.isInt(),
        Schema.isGreaterThanOrEqualTo(1),
        Schema.isLessThanOrEqualTo(500)
      ),
    })
  ).check(Schema.isMaxLength(50)),
  deadline: text(10),
  department: text(120),
  description: text(4000),
  eligibleAllPrograms: Schema.Boolean,
  expectedStart: text(10),
  programIds: Schema.Array(text(160)).check(Schema.isMaxLength(200)),
  qualifications: text(2000),
  responsibilities: text(3000),
  skills: Schema.optional(
    Schema.Array(
      Schema.Struct({
        slug: text(160),
        type: Schema.Literals(["required", "preferred"]),
      })
    ).check(Schema.isMaxLength(100))
  ),
  title: text(140),
});

export type PublicationDraft = typeof publicationDraftSchema.Type;
