import type { SectionCourseListRow } from "@catalyst-v2/core/academics";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { writeCached } from "../terms/form-action.js";

export interface SectionCourseScope {
  userId: string;
  role: string;
  assignmentId: string;
  search: string;
}

export interface BulkOutcome {
  status: "changed" | "unchanged";
  adviserId?: string;
  adviserName?: string;
  failed?: { id: string; message: string }[];
  succeeded?: string[];
}

export const sectionCourseListOptions = (
  scope: SectionCourseScope,
  initialData: SectionCourseListRow[]
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    search: scope.search,
  });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<SectionCourseListRow[]> => {
      const response = await fetch(`/admin/section-courses/list?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the section courses. Reopen the list."
        );
      }
      return response.json();
    },
    queryKey: [
      "section-courses",
      scope.userId,
      scope.role,
      scope.assignmentId,
      scope.search,
    ],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export interface BulkValues {
  adviserId: string;
  ids: string[];
  reason: string;
}

/** Optimistically assign the adviser to selected rows, then reconcile. */
export const bulkAssignAdvisers = (
  client: QueryClient,
  options: ReturnType<typeof sectionCourseListOptions>,
  values: BulkValues,
  adviserName: string
) =>
  writeCached<SectionCourseListRow[]>(
    client,
    `section-courses:${options.queryKey.join(":")}`,
    "?/bulkAssign",
    values,
    {
      optimistic: (rows) => {
        const selected = new Set(values.ids);
        return rows.map((row) =>
          selected.has(row.id) && adviserName !== ""
            ? { ...row, adviserId: values.adviserId, adviserName }
            : row
        );
      },
      reconcile: (rows, data) => {
        const outcome = data?.["outcome"] as BulkOutcome | undefined;
        if (!outcome || outcome.status === "unchanged") {
          return null;
        }
        const succeeded = outcome.succeeded
          ? new Set(outcome.succeeded)
          : new Set<string>();
        if (succeeded.size === 0) {
          return null;
        }
        return rows.map((row) =>
          succeeded.has(row.id)
            ? {
                ...row,
                adviserId: outcome.adviserId ?? row.adviserId,
                adviserName: outcome.adviserName ?? row.adviserName,
              }
            : row
        );
      },
      queryKey: options.queryKey,
    }
  );
