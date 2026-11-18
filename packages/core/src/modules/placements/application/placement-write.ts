import { Effect } from "effect";

import type { AppError } from "../../../shared/errors";
import { conflictError, notFoundError } from "../../../shared/errors";
import type { PlacementWrite } from "./ports/placements-repository";

/**
 * Turn the repository failure tag into the error that the use case returns.
 * The state message names the transition that the record refused.
 */
export const requirePlacement = <A>(
  result: PlacementWrite<A>,
  messages: { notFound: string; stateBlocked: string }
): Effect.Effect<A, AppError> =>
  "value" in result
    ? Effect.succeed(result.value)
    : Effect.fail(
        result.failure === "not_found"
          ? notFoundError(messages.notFound)
          : conflictError(messages.stateBlocked)
      );
