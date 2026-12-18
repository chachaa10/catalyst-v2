import { formatStatus } from "#lib/admin/format.ts";
import { flashDiffs } from "#lib/server/flash.server.ts";

const managerChanges = (
  previousManagerName: string | null | undefined,
  nextManagerName: string | null | undefined
) =>
  nextManagerName === null || nextManagerName === undefined
    ? []
    : flashDiffs([["Company manager", previousManagerName, nextManagerName]]);

export const verificationAssignChanges = managerChanges;

export const verificationReassignChanges = managerChanges;

export const verificationReopenChanges = (
  previousStatus: string | null | undefined,
  nextStatus: string | null | undefined
) =>
  previousStatus === null ||
  previousStatus === undefined ||
  nextStatus === null ||
  nextStatus === undefined
    ? []
    : flashDiffs([
        ["Status", formatStatus(previousStatus), formatStatus(nextStatus)],
      ]);
