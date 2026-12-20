import type { Prisma } from "@catalyst-v2/db/generated";
import { Effect, Predicate, Result, Schema, SchemaIssue } from "effect";

export type RowDecodeError = Schema.SchemaError;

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

export const decodeRow = <A, E>(
  schema: Schema.Codec<A, E>,
  row: E | Prisma.JsonValue
) => {
  const decoded = decodeRowResult(schema, row);

  if (Result.isFailure(decoded)) {
    throw decoded.failure;
  }

  return decoded.success;
};

export const decodeRowResult = <A, E>(
  schema: Schema.Codec<A, E>,
  row: E | Prisma.JsonValue
) => Schema.decodeUnknownResult(schema)(row);

export const liftRowResult = <A, X>(
  result: Result.Result<A, RowDecodeError>,
  makeError: (cause: RowDecodeError) => X
) => Effect.fromResult(Result.mapError(result, makeError));

export const decodeRowEffect = <A, E, X>(
  schema: Schema.Codec<A, E>,
  row: E | Prisma.JsonValue,
  makeError: (cause: RowDecodeError) => X
) => liftRowResult(decodeRowResult(schema, row), makeError);
