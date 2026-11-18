import { Effect } from "effect";

import { archiveOldAuditRows } from "../../audit/audit.public";
import { ReportingRepository } from "./ports/reporting-repository";

const oneYearAfter = (value: Date): Date => {
  const next = new Date(value);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
};

/**
 * The retention job moves a placement and its records to the archive one year
 * after the end. The audit rows move after the closed term plus one year.
 */
export const runRetention = Effect.fn("reporting.runRetention")(
  function* runRetention(input: { now: Date }) {
    const repository = yield* ReportingRepository;
    const before = new Date(input.now);
    before.setUTCFullYear(before.getUTCFullYear() - 1);

    const placements = yield* repository.archivePlacements({
      before,
      now: input.now,
    });

    const closedTerm = yield* repository.latestClosedTerm();
    let auditCutoff: string | null = null;
    let auditRows = 0;
    if (closedTerm) {
      const cutoff = oneYearAfter(new Date(closedTerm.endsAt));
      auditCutoff = cutoff.toISOString();
      auditRows = yield* archiveOldAuditRows({ cutoff });
    }

    return {
      auditCutoff,
      auditRows,
      documents: placements.documents,
      placements: placements.placements,
    };
  }
);
