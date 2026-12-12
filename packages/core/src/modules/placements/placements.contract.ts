import { Effect, Schema } from "effect";

export const placementStatusSchema = Schema.Literals([
  "active",
  "completed",
  "ended",
]);

export const placementListQuerySchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isMaxLength(120)),
    Schema.optional,
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  status: Schema.optional(placementStatusSchema),
});

export const endPlacementSchema = Schema.Struct({
  effectiveDate: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  placementId: Schema.String.pipe(Schema.check(Schema.isMinLength(1))),
  reason: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(2000))
  ),
});

export type PlacementListQuery = Schema.Schema.Type<
  typeof placementListQuerySchema
>;

export type EndPlacementInput = Schema.Schema.Type<typeof endPlacementSchema>;
