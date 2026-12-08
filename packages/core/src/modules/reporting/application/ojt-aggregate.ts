import type { OjtAggregateFilter } from "@core/modules/reporting/domain/ojt-aggregate";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { loadOjtAggregate } from "./export-ojt-aggregate";

export const readOjtAggregate = Effect.fn("reporting.readOjtAggregate")(
  function* readOjtAggregate(input: {
    actor: Actor;
    filter?: OjtAggregateFilter;
  }) {
    const query: Parameters<typeof loadOjtAggregate>[0] = {
      action: "read",
      actor: input.actor,
    };

    if (input.filter !== undefined) {
      query.filter = input.filter;
    }

    return yield* loadOjtAggregate(query);
  }
);
