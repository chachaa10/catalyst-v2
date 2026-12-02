import { deserialize } from "$app/forms";
import type { DataRequestRow } from "@catalyst-v2/core/reporting";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

import type { DataScope } from "./decision-view.js";

const activeWrites = new WeakMap<QueryClient, Set<string>>();

export const dataRequestOptions = (
  client: QueryClient,
  scope: DataScope,
  status: string,
  initialData: DataRequestRow[]
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    status,
  });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<DataRequestRow[]> => {
      const response = await fetch(`/admin/data-requests/rows?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the requests. Reopen Data requests."
        );
      }
      return response.json();
    },
    queryKey: [
      "admin-data-requests",
      scope.userId,
      scope.role,
      scope.assignmentId,
      status,
    ],
    refetchOnMount: () => !activeWrites.get(client)?.has(scope.userId),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export interface DecisionOutcome extends Record<string, unknown> {
  row: DataRequestRow;
  status: "changed" | "unchanged";
}

export interface DecisionFailure extends Record<string, unknown> {
  error?: string;
  notice?: { text: string };
}

export type DecisionResult =
  | { announce?: string; notice?: { text: string }; outcome: DecisionOutcome }
  | DecisionFailure;

const sendDecision = async (
  values: Record<string, string>,
  assignmentId: string
) => {
  const sent = await settle(async () => {
    const response = await fetch(`?/decide`, {
      body: new URLSearchParams({ ...values, assignment: assignmentId }),
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<DecisionResult, Record<string, unknown>>(
      await response.text()
    );
  });
  if (!sent.ok) {
    return { type: "error" as const };
  }
  const result = sent.value;
  if (result.type === "success" && result.data) {
    return { data: result.data, type: "success" as const };
  }
  if (result.type === "failure" && result.data) {
    return {
      data: result.data as unknown as DecisionFailure,
      type: "failure" as const,
    };
  }
  return { type: "error" as const };
};

const optimistic = (rows: DataRequestRow[], id: string, decision: string) =>
  rows.map((row) =>
    row.id === id
      ? {
          ...row,
          actionTaken: decision === "approved" ? "Approved" : "Rejected",
          decision,
          status: decision as DataRequestRow["status"],
        }
      : row
  );

/** Single-flight per request, so a stale rollback cannot erase a new save. */
export const writeDecision = async (
  client: QueryClient,
  options: ReturnType<typeof dataRequestOptions>,
  scope: DataScope,
  values: Record<string, string>
) => {
  const { id = "" } = values;
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(id)) {
    return { type: "error" as const };
  }
  locks.add(id);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<DataRequestRow[]>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    client.setQueryData(
      queryKey,
      optimistic(confirmed, id, values["decision"] ?? "approved"),
      { updatedAt: previous.dataUpdatedAt }
    );
  }
  const result = await sendDecision(values, scope.assignmentId);
  if (confirmed && stillCurrent()) {
    const outcome: DecisionOutcome | null =
      result.type === "success" && result.data
        ? ((result.data as { outcome?: DecisionOutcome }).outcome ?? null)
        : null;
    const next = outcome
      ? confirmed.map((row) => (row.id === outcome.row.id ? outcome.row : row))
      : confirmed;
    client.setQueryData(queryKey, next, {
      updatedAt:
        outcome?.status === "changed" ? undefined : previous.dataUpdatedAt,
    });
    if (outcome?.status === "changed") {
      await client.invalidateQueries(filter);
    }
  }
  locks.delete(id);
  return result;
};
