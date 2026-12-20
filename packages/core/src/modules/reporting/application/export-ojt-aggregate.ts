import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type {
  OjtAggregate,
  OjtAggregateFilter,
} from "@core/modules/reporting/domain/ojt-aggregate";
import { isPlacementStatus } from "@core/modules/reporting/domain/ojt-aggregate";
import { ojtAggregateCsv } from "@core/modules/reporting/domain/ojt-aggregate-csv";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import {
  reportingDatabaseError,
  reportingForbiddenError,
  reportingValidationError,
} from "./reporting-errors";
import { authorizeReporting } from "./transaction";

export const loadOjtAggregate = Effect.fn("reporting.loadOjtAggregate")(
  function* loadOjtAggregate(input: {
    action: "export" | "read";
    actor: Actor;
    filter?: OjtAggregateFilter;
  }) {
    yield* authorizeReporting({
      action: input.action,
      actor: input.actor,
      resource: "report",
      targetType: "report",
    });

    if (input.actor.role !== "admin") {
      return yield* reportingForbiddenError(
        "the_ojt_totals_belong_to_the_admin_report"
      );
    }

    const status = input.filter?.status ?? null;

    if (status !== null && !isPlacementStatus(status)) {
      return yield* reportingValidationError("choose_a_placement_state");
    }

    const repository = yield* ReportingRepository;

    return (yield* repository.readOjtAggregate({
      programId: input.filter?.programId ?? null,
      status,
      termId: input.filter?.termId ?? null,
    })) satisfies OjtAggregate;
  }
);

export const exportOjtAggregate = Effect.fn("reporting.exportOjtAggregate")(
  function* exportOjtAggregate(input: {
    actor: Actor;
    filter?: OjtAggregateFilter;
    now?: Date;
  }) {
    const now = input.now ?? (yield* DateTime.nowAsDate);

    const query: Parameters<typeof loadOjtAggregate>[0] = {
      action: "export",
      actor: input.actor,
    };

    if (input.filter !== undefined) {
      query.filter = input.filter;
    }

    const aggregate = yield* loadOjtAggregate(query);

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
    }).pipe(
      Effect.mapError((cause) => reportingDatabaseError("record_audit", cause))
    );

    return {
      exportedAt: now.toISOString(),
      filename: csv.filename,
      header: csv.header,
      rows: csv.rows,
    };
  }
);
