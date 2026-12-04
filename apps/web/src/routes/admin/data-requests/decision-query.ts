import { deserialize } from "$app/forms";
import { isDataRequestStatus } from "@catalyst-v2/core/reporting/contract";
import type { DataRequestRow } from "@catalyst-v2/core/reporting/contract";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

import type { DataScope } from "./decision-view.js";

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const isDataRequestRow = (value: unknown): value is DataRequestRow =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string";

const isDataRequestRows = (value: unknown): value is DataRequestRow[] =>
  Array.isArray(value) && value.every(isDataRequestRow);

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
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/data-requests/rows?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the requests. Reopen Data requests."
        );
      }

      const data: unknown = await response.json();

      if (!isDataRequestRows(data)) {
        throw new Error("The refresh returned an unexpected shape.");
      }

      return data;
    },
    queryKey: [
      "admin-data-requests",
      scope.userId,
      scope.role,
      scope.assignmentId,
      status,
    ],
    refetchOnMount: () => activeWrites.get(client)?.has(scope.userId) !== true,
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

const noticeSchema = z.object({ text: z.string() });

const decisionSuccessSchema = z
  .object({
    announce: z.string().optional(),
    notice: noticeSchema.optional(),
    outcome: z.unknown().optional(),
  })
  .loose();

const decisionFailureSchema = z
  .object({
    error: z.string().optional(),
    notice: noticeSchema.optional(),
  })
  .loose();

const actionResultSchema = z.object({
  data: z.unknown().optional(),
  type: z.enum(["success", "failure", "error"]),
});

const isDecisionOutcome = (value: unknown): value is DecisionOutcome =>
  typeof value === "object" &&
  value !== null &&
  "row" in value &&
  typeof value.row === "object" &&
  value.row !== null &&
  "id" in value.row &&
  typeof value.row.id === "string";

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

    const decoded: unknown = deserialize(await response.text());

    return actionResultSchema.safeParse(decoded);
  });

  if (!sent.ok || !sent.value.success) {
    return { type: "error" as const };
  }

  const result = sent.value.data;

  if (result.type === "success") {
    const data = decisionSuccessSchema.safeParse(result.data);

    if (!data.success) {
      return { type: "error" as const };
    }

    return { data: data.data, type: "success" as const };
  }

  if (result.type === "failure") {
    const data = decisionFailureSchema.safeParse(result.data);

    if (!data.success) {
      return { type: "error" as const };
    }

    const failure: DecisionFailure = { ...data.data };

    if (data.data.error !== undefined) {
      failure.error = data.data.error;
    }

    if (data.data.notice !== undefined) {
      failure.notice = data.data.notice;
    }

    return { data: failure, type: "failure" as const };
  }

  return { type: "error" as const };
};

const optimistic = (rows: DataRequestRow[], id: string, decision: string) =>
  rows.map((row) => {
    if (row.id !== id) {
      return row;
    }

    const next = {
      ...row,
      actionTaken: decision === "approved" ? "Approved" : "Rejected",
      decision,
    };

    if (isDataRequestStatus(decision)) {
      next.status = decision;
    }

    return next;
  });

interface AppliedDecision {
  readonly changed: boolean;
  readonly rows: DataRequestRow[];
  readonly updatedAt: number | undefined;
}

const applyDecisionResult: (
  confirmed: DataRequestRow[],
  id: string,
  result: Awaited<ReturnType<typeof sendDecision>>,
  updatedAt: number
) => AppliedDecision = (confirmed, id, result, updatedAt) => {
  const success = result.type === "success" ? result.data : null;

  const possible =
    success !== null && "outcome" in success ? success.outcome : null;

  const outcome = isDecisionOutcome(possible) ? possible : null;

  if (outcome === null) {
    return { changed: false, rows: confirmed, updatedAt };
  }

  return {
    changed: outcome.status === "changed",
    rows: confirmed.map((row) =>
      row.id === outcome.row.id ? outcome.row : row
    ),
    updatedAt: outcome.status === "changed" ? undefined : updatedAt,
  };
};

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
      optimistic(confirmed, id, values.decision ?? "approved"),
      { updatedAt: previous.dataUpdatedAt }
    );
  }

  const result = await sendDecision(values, scope.assignmentId);

  if (confirmed && stillCurrent()) {
    const applied = applyDecisionResult(
      confirmed,
      id,
      result,
      previous.dataUpdatedAt
    );

    client.setQueryData(queryKey, applied.rows, {
      updatedAt: applied.updatedAt,
    });

    if (applied.changed) {
      await client.invalidateQueries(filter);
    }
  }

  locks.delete(id);

  return result;
};
