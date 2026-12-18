import { flashDiffs } from "#lib/server/flash.server.ts";

export const sectionCourseReassignChanges = (
  previousAdviserName: string | null | undefined,
  nextAdviserName: string | null | undefined
) =>
  nextAdviserName === null || nextAdviserName === undefined
    ? []
    : flashDiffs([["Adviser", previousAdviserName, nextAdviserName]]);

export const sectionCourseArchiveChanges = (wasArchived: boolean) =>
  wasArchived ? [] : flashDiffs([["Status", "Active", "Archived"]]);

export const sectionCourseRestoreChanges = (wasArchived: boolean) =>
  wasArchived ? flashDiffs([["Status", "Archived", "Active"]]) : [];
