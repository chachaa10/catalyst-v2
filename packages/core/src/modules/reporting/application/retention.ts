import { archiveOldAuditRows } from "@core/modules/audit/audit.public";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import { reportingDatabaseError } from "./reporting-errors";

const oneYearAfter = (value: Date) => {
  const next = new Date(value);
  next.setUTCFullYear(next.getUTCFullYear() + 1);

  return next;
};

const oneYearBefore = (value: Date) => {
  const previous = new Date(value);
  previous.setUTCFullYear(previous.getUTCFullYear() - 1);

  return previous;
};

const oneYearAfterDate = (value: string) => oneYearAfter(new Date(value));

export const runRetention = Effect.fn("reporting.runRetention")(
  function* runRetention(input: { now: Date }) {
    const repository = yield* ReportingRepository;
    const before = oneYearBefore(input.now);

    const placements = yield* repository.archivePlacements({
      before,
      now: input.now,
    });

    const closedTerm = yield* repository.latestClosedTerm;
    let auditCutoff: string | null = null;
    let auditRows = 0;

    if (closedTerm) {
      const cutoff = oneYearAfterDate(closedTerm.endsAt);
      auditCutoff = cutoff.toISOString();
      auditRows = yield* archiveOldAuditRows({ cutoff }).pipe(
        Effect.mapError((cause) =>
          reportingDatabaseError("archive_audit", cause)
        )
      );
    }

    return {
      auditCutoff,
      auditRows,
      documents: placements.documents,
      placements: placements.placements,
    };
  }
);
