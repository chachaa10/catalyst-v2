import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { recordAuditEvent } from "../../audit/audit.public";
import { authorize } from "../../identity/identity.public";
import type { OjtAggregate, OjtAggregateFilter } from "../domain/ojt-aggregate";
import { isPlacementStatus } from "../domain/ojt-aggregate";
import { ojtAggregateCsv } from "../domain/ojt-aggregate-csv";
import { ReportingRepository } from "./ports/reporting-repository";

/**
 * The Admin totals, read once for the screen and for the CSV.
 * The role check holds here, so both callers share one rule.
 */
export const loadOjtAggregate = Effect.fn("reporting.loadOjtAggregate")(
  function* loadOjtAggregate(input: {
    action: "export" | "read";
    actor: Actor;
    filter?: OjtAggregateFilter;
  }) {
    yield* authorize({
      action: input.action,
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
    const status = input.filter?.status ?? null;
    if (status !== null && !isPlacementStatus(status)) {
      return yield* validationError(
        `Choose one of the placement states: ${["active", "completed", "ended"].join(", ")}.`
      );
    }
    const repository = yield* ReportingRepository;
    return (yield* repository.readOjtAggregate({
      programId: input.filter?.programId ?? null,
      status,
      termId: input.filter?.termId ?? null,
    })) satisfies OjtAggregate;
  }
);

/**
 * The CSV for the same totals.
 * Each program and each term holds one row, and the last row is the total.
 */
export const exportOjtAggregate = Effect.fn("reporting.exportOjtAggregate")(
  function* exportOjtAggregate(input: {
    actor: Actor;
    filter?: OjtAggregateFilter;
    now?: Date;
  }) {
    const now = input.now ?? new Date();
    const aggregate = yield* loadOjtAggregate({
      action: "export",
      actor: input.actor,
      filter: input.filter,
    });
    const csv = ojtAggregateCsv(aggregate, now, {
      status: input.filter?.status ?? null,
    });
    yield* recordAuditEvent({
      action: "report.export",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: {
        filename: csv.filename,
        rows: csv.rows.length,
        scope: "ojt_aggregate",
      },
      outcome: "done",
      targetId: null,
      targetType: "report",
    });
    return {
      exportedAt: now.toISOString(),
      filename: csv.filename,
      header: csv.header,
      rows: csv.rows,
    };
  }
);
