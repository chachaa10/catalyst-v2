import type { CourseRow } from "@catalyst-v2/core/academics";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { writeCached } from "../terms/form-action.js";

export interface CourseScope {
  userId: string;
  role: string;
  assignmentId: string;
}

export interface CourseFailure {
  error?: string;
  errors?: { hours?: string[]; id?: string[] };
  values?: { hours: string; id: string };
}

export const courseListOptions = (
  scope: CourseScope,
  initialData: CourseRow[]
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<CourseRow[]> => {
      const response = await fetch(`/admin/courses/courses?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the course list. Reopen Courses.");
      }
      return response.json();
    },
    queryKey: ["courses", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

/** Save one row of hours with a scoped optimistic update and reconciliation. */
export const saveCourseHours = (
  client: QueryClient,
  options: ReturnType<typeof courseListOptions>,
  values: { hours: string; id: string }
) =>
  writeCached<CourseRow[]>(
    client,
    `course:${values.id}`,
    "?/saveHours",
    values,
    {
      optimistic: (rows) => {
        const hours = Number(values.hours);
        if (!Number.isFinite(hours)) {
          return rows;
        }
        return rows.map((row) =>
          row.id === values.id ? { ...row, defaultHours: hours } : row
        );
      },
      reconcile: (rows, data) => {
        if (typeof data?.["id"] !== "string" || data["unchanged"] === true) {
          return null;
        }
        const hours = Number(data["hours"]);
        if (!Number.isFinite(hours)) {
          return null;
        }
        return rows.map((row) =>
          row.id === data["id"] ? { ...row, defaultHours: hours } : row
        );
      },
      queryKey: options.queryKey,
    }
  );
