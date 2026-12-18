import { formatDate } from "#lib/admin/format.ts";
import { flashDiffs } from "#lib/server/flash.server.ts";

export const placementEndChanges = (
  previousEndsAt: string | Date | null | undefined,
  effectiveDate: string | Date | null | undefined
) =>
  flashDiffs([
    ["End date", formatDate(previousEndsAt), formatDate(effectiveDate)],
  ]);

export const placementReassignChanges = (
  previousAdviserName: string | null | undefined,
  nextAdviserName: string | null | undefined
) => flashDiffs([["Adviser", previousAdviserName, nextAdviserName]]);
