import type { Actor } from "@catalyst-v2/core/identity";
import { readRepresentativeInternSummaries } from "@catalyst-v2/core/ojt-records";

import type { RepresentativePlacementRow } from "#lib/features/adviser/work-records.ts";
import { placementStatusOf } from "#lib/features/adviser/work-records.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { workPageRequest, workPageSize } from "#lib/server/work-page.server.ts";

const emptyRepresentativeRows: RepresentativePlacementRow[] = [];

export const loadRepresentativePlacements = async (actor: Actor, url: URL) => {
  const students = workPageRequest(url, "page");

  const result = await runServerEffect(
    readRepresentativeInternSummaries({ actor, ...students.query })
  );

  if (!result.ok) {
    return {
      error: diagnose(result.error).message,
      rows: emptyRepresentativeRows,
    };
  }

  const rows: RepresentativePlacementRow[] = result.value
    .slice(0, workPageSize)
    .map((row) => {
      const status = placementStatusOf(row.status);

      return {
        adviserName: row.adviserName,
        branchName: row.branchName,
        officialMinutes: row.credit.officialMinutes,
        officialStartDate: row.officialStartDate,
        positionTitle: row.positionTitle,
        programName: row.programName,
        remainingMinutes: row.credit.remainingMinutes,
        semesterEndDate: row.semesterEndDate,
        slug: row.slug,
        statusLabel: status.label,
        studentName: row.studentName,
        targetMinutes: row.credit.targetMinutes,
      };
    });

  return {
    error: null,
    rows,
    students: students.links(result.value.length),
  };
};
