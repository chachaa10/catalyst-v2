import type { AppError } from "@core/shared/errors";
import { conflictError, notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import type { PlacementWrite } from "./ports/placements-repository";

export const requirePlacement = <A>(
  result: PlacementWrite<A>,
  messages: { notFound: string; stateBlocked: string }
) =>
  ("value" in result
    ? Effect.succeed(result.value)
    : Effect.fail(
        result.failure === "not_found"
          ? notFoundError(messages.notFound)
          : conflictError(messages.stateBlocked)
      )) satisfies Effect.Effect<A, AppError>;
