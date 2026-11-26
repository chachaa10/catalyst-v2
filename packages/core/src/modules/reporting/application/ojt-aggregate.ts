import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type { OjtAggregateFilter } from "../domain/ojt-aggregate";
import { ReportingRepository } from "./ports/reporting-repository";

/**
 * The Admin reads totals by program, term, and OJT status.
 * The query returns no individual record.
 */
export const readOjtAggregate = Effect.fn("reporting.readOjtAggregate")(
  function* readOjtAggregate(input: {
    actor: Actor;
    filter?: OjtAggregateFilter;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "report",
      targetType: "report",
    });
    // The school totals belong to the Admin. The adviser report is the workload.
    if (input.actor.role !== "admin") {
      return yield* forbiddenError(
        "The OJT totals belong to the Admin report."
      );
    }
    const repository = yield* ReportingRepository;
    return yield* repository.readOjtAggregate({
      programId: input.filter?.programId ?? null,
      termId: input.filter?.termId ?? null,
    });
  }
);
