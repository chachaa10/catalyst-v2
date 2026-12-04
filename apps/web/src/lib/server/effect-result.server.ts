import type { AppServices } from "@catalyst-v2/core/layers";
import type { Effect } from "effect";
import { Cause, Exit } from "effect";

import { runtime } from "./runtime.server";

export type ServerEffectResult<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: unknown };

export const runServerEffect = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
) => {
  const exit = await runtime.runPromiseExit(effect);

  if (Exit.isSuccess(exit)) {
    return { ok: true, value: exit.value } satisfies ServerEffectResult<A>;
  }

  return {
    error: Cause.squash(exit.cause),
    ok: false,
  } satisfies ServerEffectResult<A>;
};
