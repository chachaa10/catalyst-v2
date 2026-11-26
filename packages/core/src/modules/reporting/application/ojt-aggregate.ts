import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import type { OjtAggregateFilter } from "../domain/ojt-aggregate";
import { loadOjtAggregate } from "./export-ojt-aggregate";

/**
 * The Admin reads totals by program, term, and OJT status.
 * The query returns no individual record, and the CSV reads the same value.
 */
export const readOjtAggregate = Effect.fn("reporting.readOjtAggregate")(
  function* readOjtAggregate(input: {
    actor: Actor;
    filter?: OjtAggregateFilter;
  }) {
    return yield* loadOjtAggregate({
      action: "read",
      actor: input.actor,
      filter: input.filter,
    });
  }
);
