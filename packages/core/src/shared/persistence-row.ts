import { Result, Schema } from "effect";

export const decodeRow = <A, E>(schema: Schema.Codec<A, E>, row: E) => {
  const decoded = Schema.decodeUnknownResult(schema)(row);

  if (Result.isFailure(decoded)) {
    throw decoded.failure;
  }

  return decoded.success;
};
