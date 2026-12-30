import type { AppServices } from "@catalyst-v2/core/layers";
import type { Effect } from "effect";
import { Cause, Exit } from "effect";

const loadRuntime = async () => {
  const module = await import("./runtime.server");

  return module.runtime;
};

let runtimePromise: ReturnType<typeof loadRuntime> | undefined;

export type ServerEffectResult<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: unknown };

export const runServerEffect = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
) => {
  const runtime = await (runtimePromise ??= loadRuntime());
  const exit = await runtime.runPromiseExit(effect);

  if (Exit.isSuccess(exit)) {
    return { ok: true, value: exit.value } satisfies ServerEffectResult<A>;
  }

  return {
    error: Cause.squash(exit.cause),
    ok: false,
  } satisfies ServerEffectResult<A>;
};
