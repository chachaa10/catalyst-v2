import type { Prisma } from "@catalyst-v2/db/generated";
import { Effect, Predicate, Result, Schema, SchemaIssue } from "effect";

const isJsonObject = (value: unknown): value is Prisma.JsonObject =>
  Predicate.isObject(value) && !Array.isArray(value);

export const jsonObjectRowSchema = Schema.declareConstructor<
  Prisma.JsonObject,
  Prisma.JsonValue
>()(
  [],
  () => (value, ast, options) =>
    isJsonObject(value)
      ? Effect.succeed(value)
      : Effect.fail(new SchemaIssue.InvalidType(ast, value, options))
);

export const decodeRow = <A, E>(schema: Schema.Codec<A, E>, row: E) => {
  const decoded = Schema.decodeUnknownResult(schema)(row);

  if (Result.isFailure(decoded)) {
    throw decoded.failure;
  }

  return decoded.success;
};
