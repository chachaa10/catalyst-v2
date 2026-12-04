import type { OjtAggregateFilter } from "@core/modules/reporting/domain/ojt-aggregate";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { loadOjtAggregate } from "./export-ojt-aggregate";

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
