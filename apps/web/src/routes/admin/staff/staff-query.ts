import { applyAction, deserialize } from "$app/forms";
import type { StaffAccount } from "@catalyst-v2/core/identity";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

import type { StaffData } from "./staff-data.server.js";
import type { StaffScope } from "./staff-view.js";

const activeWrites = new WeakMap<QueryClient, Set<string>>();

/** The load seeds the first render. Query only refreshes an interactive list. */
export const staffRowsOptions = (
  client: QueryClient,
  scope: StaffScope,
  initialData: StaffData
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<StaffData> => {
      const response = await fetch(`/admin/staff/rows?${params}`, { signal });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the staff list. Reopen Staff.");
      }
      return response.json();
    },
    queryKey: ["admin-staff", scope.userId, scope.role, scope.assignmentId],
    refetchOnMount: () => !activeWrites.get(client)?.has(scope.userId),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export type StaffAction = "deactivate" | "reactivate";

export interface StaffOutcome {
  state: "active" | "deactivated";
  status: "changed" | "unchanged";
  userId: string;
}

export interface StaffFailure extends Record<string, unknown> {
  error?: string;
  message?: string;
  ok: false;
}

export type StaffResult =
  | { announce?: string; message?: string; ok: true; outcome: StaffOutcome }
  | StaffFailure;

const post = async (
  action: StaffAction,
  values: Record<string, string>,
  assignmentId: string
) => {
  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body: new URLSearchParams({ ...values, assignment: assignmentId }),
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<StaffResult, Record<string, unknown>>(
      await response.text()
    );
  });
  if (!sent.ok) {
    return { type: "error" as const };
  }
  const result = sent.value;
  if (result.type === "redirect") {
    await applyAction(result);
    return { type: "redirect" as const };
  }
  if (result.type === "success" && result.data) {
    return { data: result.data, type: "success" as const };
  }
  if (result.type === "failure" && result.data) {
    return {
      data: result.data as unknown as StaffFailure,
      type: "failure" as const,
    };
  }
  return { type: "error" as const };
};

const applyOutcome = (
  rows: StaffAccount[],
  outcome: StaffOutcome
): StaffAccount[] =>
  rows.map((row) =>
    row.id === outcome.userId ? { ...row, state: outcome.state } : row
  );

/** Single-flight per account, so an older rollback cannot erase a newer save. */
export const writeStaff = async (
  client: QueryClient,
  options: ReturnType<typeof staffRowsOptions>,
  scope: StaffScope,
  action: StaffAction,
  values: Record<string, string>
) => {
  const { userId: targetId = "" } = values;
  const key = `${scope.userId}:${targetId}`;
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(key)) {
    return { type: "error" as const };
  }
  locks.add(key);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<StaffData>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;
  const optimisticState = action === "deactivate" ? "deactivated" : "active";
  if (confirmed && stillCurrent()) {
    client.setQueryData(
      queryKey,
      {
        ...confirmed,
        rows: applyOutcome(confirmed.rows, {
          state: optimisticState,
          status: "changed",
          userId: targetId,
        }),
      },
      { updatedAt: previous.dataUpdatedAt }
    );
  }
  const result = await post(action, values, scope.assignmentId);
  if (confirmed && stillCurrent()) {
    const outcome: StaffOutcome | null =
      result.type === "success" && result.data
        ? ((result.data as { outcome?: StaffOutcome }).outcome ?? null)
        : null;
    client.setQueryData(
      queryKey,
      {
        ...confirmed,
        rows: outcome ? applyOutcome(confirmed.rows, outcome) : confirmed.rows,
      },
      { updatedAt: outcome ? undefined : previous.dataUpdatedAt }
    );
    if (outcome?.status === "changed") {
      await client.invalidateQueries(filter);
    }
  }
  locks.delete(key);
  return result;
};
