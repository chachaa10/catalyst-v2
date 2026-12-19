import { Effect, Schema } from "effect";

import {
  allowanceFilters,
  closingFilters,
  discoverySorts,
  discoveryTabs,
  eligibilityFilters,
  scheduleFilters,
} from "./domain/discovery";

const dateInputPattern = /^\d{4}-\d{2}-\d{2}$/u;

const textField = (maxLength: number, fallback = "") =>
  Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(maxLength)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(fallback))
  );

export const savedSearchNameSchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(100))
);

export const savedSearchKeySchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(100))
);

export const postingSlugSchema = Schema.String.pipe(
  Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(160))
);

export const dateInputSchema = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMaxLength(10),
    Schema.isPattern(dateInputPattern)
  ),
  Schema.optional,
  Schema.withDecodingDefault(Effect.succeed(""))
);

export const dateInputOrEmptySchema = Schema.Union([
  Schema.Literal(""),
  Schema.String.pipe(
    Schema.check(Schema.isPattern(dateInputPattern), Schema.isMaxLength(10))
  ),
]).pipe(Schema.optional, Schema.withDecodingDefault(Effect.succeed("")));

export const discoveryCriteriaFields = {
  allowance: Schema.Literals(allowanceFilters).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("all" as const))
  ),
  closing: Schema.Literals(closingFilters).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("any" as const))
  ),
  eligibility: Schema.Literals(eligibilityFilters).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("all" as const))
  ),
  industry: textField(120, "all"),
  location: textField(160),
  program: textField(160, "all"),
  q: textField(160),
  schedule: Schema.Literals(scheduleFilters).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("all" as const))
  ),
  skills: Schema.Array(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(120))
    )
  ).pipe(Schema.optional, Schema.withDecodingDefault(Effect.succeed([]))),
  sort: Schema.Literals(discoverySorts).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("match" as const))
  ),
  startFrom: dateInputOrEmptySchema,
  startTo: dateInputOrEmptySchema,
  tab: Schema.Literals(discoveryTabs).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed("recommended" as const))
  ),
};

export const discoveryCriteriaSchema = Schema.Struct(discoveryCriteriaFields);

export const discoveryQuerySchema = Schema.Struct({
  ...discoveryCriteriaFields,
  page: Schema.Number.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(1))
  ),
  posting: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(160))
    )
  ).pipe(Schema.optional, Schema.withDecodingDefault(Effect.succeed(null))),
  savedSearch: Schema.NullOr(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(100))
    )
  ).pipe(Schema.optional, Schema.withDecodingDefault(Effect.succeed(null))),
  tab: Schema.NullOr(Schema.Literals(discoveryTabs)).pipe(
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(null))
  ),
});

export const saveSearchFormSchema = Schema.Struct({
  ...discoveryCriteriaFields,
  name: savedSearchNameSchema,
});

export const updateSavedSearchFormSchema = Schema.Struct({
  ...discoveryCriteriaFields,
  name: savedSearchNameSchema,
  savedSearch: savedSearchKeySchema,
});

export const renameSavedSearchFormSchema = Schema.Struct({
  name: savedSearchNameSchema,
  savedSearch: savedSearchKeySchema,
});

export const deleteSavedSearchFormSchema = Schema.Struct({
  savedSearch: savedSearchKeySchema,
});

export const bookmarkToggleFormSchema = Schema.Struct({
  postingId: postingSlugSchema,
  saved: Schema.Literals(["true", "false"]),
});

export const removeBookmarkFormSchema = Schema.Struct({
  postingId: postingSlugSchema,
});

export type DiscoveryCriteriaPayload = Schema.Schema.Type<
  typeof discoveryCriteriaSchema
>;

export type DiscoveryQueryPayload = Schema.Schema.Type<
  typeof discoveryQuerySchema
>;

export type SaveSearchFormPayload = Schema.Schema.Type<
  typeof saveSearchFormSchema
>;

export type UpdateSavedSearchFormPayload = Schema.Schema.Type<
  typeof updateSavedSearchFormSchema
>;

export type RenameSavedSearchFormPayload = Schema.Schema.Type<
  typeof renameSavedSearchFormSchema
>;

export type DeleteSavedSearchFormPayload = Schema.Schema.Type<
  typeof deleteSavedSearchFormSchema
>;

export type BookmarkToggleFormPayload = Schema.Schema.Type<
  typeof bookmarkToggleFormSchema
>;

export type RemoveBookmarkFormPayload = Schema.Schema.Type<
  typeof removeBookmarkFormSchema
>;
