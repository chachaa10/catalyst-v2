import { applyAction, deserialize } from "$app/forms";
import type { ActionResult } from "$app/forms";
import type { StaffAccount } from "@catalyst-v2/core/identity";
import { roles, scopeTypes } from "@core/shared/roles";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

import type { StaffData } from "./staff-data.server.js";
import type { StaffScope } from "./staff-view.js";

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const blockedStaffViewSchema = z.object({
  courseIds: z.array(z.string()),
  email: z.string(),
  name: z.string(),
  placementIds: z.array(z.string()),
  reviewRequestIds: z.array(z.string()),
  role: z.enum(["adviser", "auditor"]),
  userId: z.string(),
});

const staffAccountSchema = z.object({
  deactivatedAt: z.coerce.date().nullable(),
  email: z.string(),
  id: z.string(),
  name: z.string(),
  role: z.enum(roles),
  scopeId: z.string().nullable(),
  scopeType: z.enum(scopeTypes).nullable(),
  state: z.enum(["active", "deactivated", "invited"]),
});

const staffDataSchema = z.object({
  blockedStaff: z.array(blockedStaffViewSchema),
  rows: z.array(staffAccountSchema),
  setupLoaded: z.boolean(),
});

export const staffRowsOptions = (
  client: QueryClient,
  scope: StaffScope,
  initialData: StaffData
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/staff/rows?${params}`, { signal });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the staff list. Reopen Staff.");
      }

      const data: unknown = await response.json();
      const parsed = staffDataSchema.safeParse(data);

      if (!parsed.success) {
        throw new Error("Could not refresh the staff list. Reopen Staff.");
      }

      return parsed.data satisfies StaffData;
    },
    queryKey: ["admin-staff", scope.userId, scope.role, scope.assignmentId],
    refetchOnMount: () => activeWrites.get(client)?.has(scope.userId) !== true,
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

const staffOutcomeSchema = z.object({
  state: z.enum(["active", "deactivated"]),
  status: z.enum(["changed", "unchanged"]),
  userId: z.string(),
});

const staffActionValueSchema = z.union([
  staffOutcomeSchema,
  z.boolean(),
  z.number(),
  z.string(),
  z.null(),
]);

const staffActionDataSchema = z.record(z.string(), staffActionValueSchema);

const actionResultSchema = z.object({
  data: staffActionDataSchema.optional(),
  error: z.unknown().optional(),
  location: z.string().optional(),
  status: z.number().optional(),
  type: z.enum(["error", "failure", "redirect", "success"]),
});

type StaffActionData = z.infer<typeof staffActionDataSchema>;

type StaffPostResult =
  | { data: { outcome: StaffOutcome }; type: "success" }
  | { data: StaffActionData; type: "failure" }
  | { type: "error" }
  | { type: "redirect" };

export type StaffFailure = StaffActionData & {
  error?: string;
  message?: string;
  ok: false;
};

export type StaffResult =
  | { announce?: string; message?: string; ok: true; outcome: StaffOutcome }
  | StaffFailure;

const post = async (
  action: StaffAction,
  values: Record<string, string>,
  assignmentId: string
) => {
  const sent = await settle<ActionResult<StaffActionData, StaffActionData>>(
    async () => {
      const response = await fetch(`?/${action}`, {
        body: new URLSearchParams({ ...values, assignment: assignmentId }),
        headers: { accept: "application/json", "x-sveltekit-action": "true" },
        method: "POST",
      });

      const result: ActionResult<StaffActionData, StaffActionData> =
        deserialize<StaffActionData, StaffActionData>(await response.text());

      return result;
    }
  );

  if (!sent.ok) {
    return { type: "error" } satisfies StaffPostResult;
  }

  const rawResult: unknown = sent.value;
  const parsedResult = actionResultSchema.safeParse(rawResult);

  if (!parsedResult.success) {
    return { type: "error" } satisfies StaffPostResult;
  }

  const result = parsedResult.data;

  if (result.type === "redirect" && result.location !== undefined) {
    await applyAction({
      location: result.location,
      status: result.status ?? 303,
      type: "redirect",
    } satisfies ActionResult<StaffActionData, StaffActionData>);

    return { type: "redirect" } satisfies StaffPostResult;
  }

  if (result.type === "success" && result.data !== undefined) {
    const parsed = staffOutcomeSchema.safeParse(result.data.outcome);

    if (!parsed.success) {
      return { type: "error" } satisfies StaffPostResult;
    }

    return {
      data: { outcome: parsed.data },
      type: "success",
    } satisfies StaffPostResult;
  }

  if (result.type === "failure" && result.data !== undefined) {
    return { data: result.data, type: "failure" } satisfies StaffPostResult;
  }

  return { type: "error" } satisfies StaffPostResult;
};

const applyOutcome = (rows: StaffAccount[], outcome: StaffOutcome) =>
  rows.map((row) =>
    row.id === outcome.userId ? { ...row, state: outcome.state } : row
  );

const outcomeOf = (result: StaffPostResult) =>
  result.type === "success" && result.data !== undefined
    ? result.data.outcome
    : null;

const reconcileRows = (rows: StaffAccount[], outcome: StaffOutcome | null) =>
  outcome ? applyOutcome(rows, outcome) : rows;

const updatedAtOf = (outcome: StaffOutcome | null, fallback: number) =>
  outcome === null ? undefined : fallback;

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
    const outcome = outcomeOf(result);

    client.setQueryData(
      queryKey,
      {
        ...confirmed,
        rows: reconcileRows(confirmed.rows, outcome),
      },
      { updatedAt: updatedAtOf(outcome, previous.dataUpdatedAt) }
    );

    if (outcome?.status === "changed") {
      await client.invalidateQueries(filter);
    }
  }

  locks.delete(key);

  return result;
};
