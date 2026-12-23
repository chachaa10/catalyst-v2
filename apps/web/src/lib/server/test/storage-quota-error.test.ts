import { fileStorageError } from "@catalyst-v2/core/documents";
import type { AppServices } from "@catalyst-v2/core/layers";
import type { Effect } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import type { ServerEffectResult } from "@/lib/server/effect-result.server";

type RunnerResult =
  | { readonly error: unknown; readonly ok: false }
  | { readonly ok: true; readonly value: unknown };

interface Runner {
  result: RunnerResult;
}

const runner: Runner = {
  result: { ok: true, value: undefined },
};

const isRunnerResult = <A, E>(
  value: RunnerResult,
  effect: Effect.Effect<A, E, AppServices> | undefined
): value is ServerEffectResult<A> => "ok" in value && effect !== undefined;

vi.doMock(import("@/lib/server/effect-result.server"), () => ({
  runServerEffect: async <A, E>(effect?: Effect.Effect<A, E, AppServices>) => {
    const { result } = runner;

    if (!isRunnerResult<A, E>(result, effect)) {
      throw new Error("Expected a runner result.");
    }

    return await Promise.resolve(result);
  },
}));

const { diagnose } = await import("@/lib/server/error-message.server");

const { mapDocumentFailure } =
  await import("@/lib/server/module-error-mapping/students.server");

describe("storage quota failure mapping", () => {
  it("maps a full file storage quota to an unavailable message", () => {
    const error = fileStorageError({
      reason: "storage_quota_exceeded",
      transient: false,
    });

    expect(mapDocumentFailure(error)).toMatchObject({
      code: "UNAVAILABLE",
      message: "File storage is full. Ask an administrator to free space.",
    });

    const failure = diagnose(error);

    expect(failure.code).toBe("UNAVAILABLE");
    expect(failure.status).toBe(503);
    expect(failure.message).toBe(
      "File storage is full. Ask an administrator to free space."
    );
  });
});
