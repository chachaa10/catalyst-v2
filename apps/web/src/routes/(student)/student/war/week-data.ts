/**
 * Cache policy for the student weekly report screen.
 *
 * SvelteKit `load` owns the first render. A scoped TanStack Query owns the
 * later reads, so a write after a draft or an upload refreshes only this list.
 * The query key holds the actor and assignment, so private weeks never cross
 * account boundaries.
 */
import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { HoursProgress, WarWeekRow } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";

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

export interface WeekFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: Record<string, string>;
}

export type WeekOutcome =
  | { status: "changed"; reportId: string; message?: string }
  | { status: "unchanged"; reportId: string; message?: string };

export type WeekWriteResult =
  | { ok: true; outcome: WeekOutcome }
  | { ok: false; failure: WeekFailure };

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
    queryFn: async ({ signal }): Promise<WeekData> => {
      const response = await fetch(`/student/war/data?${params}`, { signal });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the weekly reports. Reopen the page."
        );
      }
      return response.json();
    },
    queryKey: weekQueryKey(scope),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

/** Post one named action as an enhanced form would, with the same result. */
export const sendWeekAction = async (
  action: string,
  values: Record<string, string>,
  scope: StudentScope
): Promise<WeekWriteResult> => {
  const body = new URLSearchParams({
    ...values,
    assignment: scope.assignmentId,
  });
  const response = await fetch(`?/${action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<{ outcome: WeekOutcome }, Record<string, unknown>>(
    await response.text()
  );
  if (result.type === "success" && result.data) {
    return { ok: true, outcome: result.data.outcome };
  }
  if (result.type === "failure" && result.data) {
    return {
      ok: false,
      failure: result.data as unknown as WeekFailure,
    };
  }
  if (result.type === "redirect") {
    await applyAction(result);
  }
  return {
    ok: false,
    failure: { error: "Could not save the week. Try again." },
  };
};

/** Apply an optimistic row and keep the snapshot for rollback. */
export const writeWeekCache = async (
  client: QueryClient,
  options: ReturnType<typeof weekQueryOptions>,
  optimistic: (data: WeekData) => WeekData,
  send: () => Promise<WeekWriteResult>
): Promise<WeekWriteResult> => {
  const filter = { exact: true, queryKey: options.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<WeekData>(options.queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    const next = optimistic(confirmed);
    if (next !== confirmed) {
      client.setQueryData(options.queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await settle(send);
  if (confirmed && stillCurrent()) {
    const changed =
      result.ok && result.value.ok && result.value.outcome.status === "changed";
    client.setQueryData(options.queryKey, confirmed, {
      updatedAt: changed ? undefined : previous.dataUpdatedAt,
    });
    if (changed) {
      void client.invalidateQueries(filter);
    }
  }
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: {
          error:
            "Could not confirm the save. Reopen the weeks before trying again.",
        },
      };
};
