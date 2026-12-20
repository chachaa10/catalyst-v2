import { Data, Effect, Result, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "./persistence-row";

const rowSchema = Schema.Struct({ slug: Schema.String });

class DecodeFailure extends Data.TaggedError("DecodeFailure")<{
  readonly cause: Schema.SchemaError;
}> {}

describe("row decoding", () => {
  it("returns a successful Result for a valid row", () => {
    const decoded = decodeRowResult(rowSchema, { slug: "notice-1" });

    expect(Result.isSuccess(decoded)).toBeTruthy();
    expect(Result.getOrNull(decoded)).toStrictEqual({ slug: "notice-1" });
  });

  it("returns a failure Result for a malformed row", () => {
    const decoded = decodeRowResult(rowSchema, { slug: 7 });

    expect(Result.isFailure(decoded)).toBeTruthy();
  });

  it("maps a decode failure into the supplied error", async () => {
    const result = await Effect.runPromise(
      Effect.result(
        decodeRowEffect(
          rowSchema,
          { slug: 7 },
          (cause) => new DecodeFailure({ cause })
        )
      )
    );

    expect(Result.isFailure(result)).toBeTruthy();
  });

  it("decodes a valid row inside an Effect", async () => {
    const decoded = await Effect.runPromise(
      decodeRowEffect(
        rowSchema,
        { slug: "notice-2" },
        (cause) => new DecodeFailure({ cause })
      )
    );

    expect(decoded).toStrictEqual({ slug: "notice-2" });
  });

  it("lifts an existing decode Result into an Effect", async () => {
    const decoded = decodeRowResult(rowSchema, { slug: 7 });

    const result = await Effect.runPromise(
      Effect.result(
        liftRowResult(decoded, (cause) => new DecodeFailure({ cause }))
      )
    );

    expect(Result.isFailure(result)).toBeTruthy();
  });
});
