import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import type { HoursProgress, WarWeekRow } from "#lib/ojt/views.js";

export type OjtRead<T> =
  | { ok: true; value: T }
  | { ok: false; failure: { code: string; message: string } };

export interface WeekData {
  hours: OjtRead<HoursProgress>;
  weeks: OjtRead<WarWeekRow[]>;
}

export interface StudentScope {
  userId: string;
  role: string;
  assignmentId: string;
}

interface ReadState {
  readonly ok: boolean;
}

const readStateSchema = z.object({ ok: z.boolean() });

const isOjtRead = (value: unknown): value is ReadState =>
  readStateSchema.safeParse(value).success;

const isWeekData = (value: unknown): value is WeekData =>
  typeof value === "object" &&
  value !== null &&
  "hours" in value &&
  isOjtRead(value.hours) &&
  "weeks" in value &&
  isOjtRead(value.weeks);

export const weekQueryKey = (scope: StudentScope) =>
  ["student-war-weeks", scope.userId, scope.role, scope.assignmentId] as const;

export const weekQueryOptions = (
  scope: StudentScope,
  initialData: WeekData
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/student/war/data?${params}`, { signal });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the weekly reports. Reopen the page."
        );
      }

      const data: unknown = await response.json();

      if (!isWeekData(data)) {
        throw new Error(
          "Could not refresh the weekly reports. Reopen the page."
        );
      }

      return data;
    },
    queryKey: weekQueryKey(scope),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};
