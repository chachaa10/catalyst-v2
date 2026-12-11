import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

import type {
  Group,
  GroupView,
  MatrixFailure,
  MatrixSuccess,
} from "./groups.js";
import { groupParam } from "./groups.js";

export interface PermissionScope {
  assignmentId: string;
  role: string;
  userId: string;
}

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const permissionCellSchema = z.object({
  action: z.string(),
  allowed: z.boolean(),
  key: z.string(),
  resource: z.string(),
  role: z.string(),
});

const matrixColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
});

const matrixRowSchema = z.object({
  cells: z.array(permissionCellSchema),
  key: z.string(),
  label: z.string(),
});

const groupViewSchema = z.object({
  allowed: z.number(),
  cells: z.array(permissionCellSchema),
  columns: z.array(matrixColumnSchema),
  group: z.object({ kind: z.enum(["role", "resource"]), value: z.string() }),
  label: z.string(),
  param: z.string(),
  rows: z.array(matrixRowSchema),
  total: z.number(),
});

const matrixSuccessSchema = z.object({
  allowed: z.array(z.string()),
  group: z.string(),
  status: z.enum(["changed", "unchanged"]),
});

const matrixFailureSchema = z.object({
  error: z.string(),
  group: z.string(),
  status: z.literal("failure"),
  values: z.array(z.string()),
});

const actionResultSchema = z.discriminatedUnion("type", [
  z.object({
    data: matrixSuccessSchema,
    location: z.string(),
    status: z.number(),
    type: z.literal("success"),
  }),
  z.object({
    data: matrixFailureSchema,
    location: z.string(),
    status: z.number(),
    type: z.literal("failure"),
  }),
  z.object({
    location: z.string(),
    status: z.number(),
    type: z.literal("redirect"),
  }),
  z.object({
    location: z.string().optional(),
    status: z.number().optional(),
    type: z.literal("error"),
  }),
]);

export const permissionGroupOptions = (
  client: QueryClient,
  scope: PermissionScope,
  group: Group,
  initialData: GroupView
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    view: groupParam(group),
  });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/permissions/group?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the permission group. Reopen the matrix."
        );
      }

      const parsed = groupViewSchema.safeParse(await response.json());

      if (!parsed.success) {
        throw new Error(
          "Could not refresh the permission group. Reopen the matrix."
        );
      }

      return parsed.data;
    },
    queryKey: [
      "permissions",
      scope.userId,
      scope.role,
      scope.assignmentId,
      group.kind,
      group.value,
    ],
    refetchOnMount: () =>
      activeWrites.get(client)?.has(groupParam(group)) !== true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

type Options = ReturnType<typeof permissionGroupOptions>;

export type WriteResult =
  | { ok: true; result: MatrixSuccess }
  | { ok: false; failure: MatrixFailure };

const sendAction = async (
  group: Group,
  cells: string[],
  assignmentId: string
) => {
  const body = new URLSearchParams({
    assignment: assignmentId,
    group: groupParam(group),
  });

  for (const key of cells) {
    body.append("cells", key);
  }

  const response = await fetch(
    `?view=${encodeURIComponent(groupParam(group))}&/save`,
    {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    }
  );

  const raw: unknown = deserialize(await response.text());
  const result = actionResultSchema.safeParse(raw);

  if (result.success && result.data.type === "success") {
    return { ok: true, result: result.data.data };
  }

  if (result.success && result.data.type === "failure") {
    return { ok: false, failure: result.data.data };
  }

  if (result.success && result.data.type === "redirect") {
    await applyAction({
      location: result.data.location,
      status: result.data.status,
      type: "redirect",
    });
  }

  return {
    ok: false,
    failure: {
      error: "Could not save the permission change. Try again.",
      group: groupParam(group),
      status: "failure",
      values: cells,
    },
  };
};

const withAllowed = (view: GroupView, allowed: Set<string>) => {
  const cells = view.cells.map((cell) => ({
    ...cell,
    allowed: allowed.has(cell.key),
  }));

  return {
    ...view,
    allowed: cells.filter((cell) => cell.allowed).length,
    cells,
  };
};

const optimistic = (view: GroupView, cells: string[]) =>
  withAllowed(view, new Set(cells));

const reconcile = (view: GroupView, allowed: string[]) =>
  withAllowed(view, new Set(allowed));

const writeFailure = (key: string, cells: string[], error: string) => ({
  ok: false,
  failure: {
    error,
    group: key,
    status: "failure",
    values: cells,
  },
});

interface CachedEntry {
  readonly queryKey: readonly unknown[];
}

const confirmedView = (
  client: QueryClient,
  filter: { exact: boolean; queryKey: Options["queryKey"] },
  entry: CachedEntry | undefined
) => Boolean(entry) && client.getQueryCache().find(filter) === entry;

const applyOptimistic = (
  client: QueryClient,
  queryKey: Options["queryKey"],
  updatedAt: number,
  confirmed: GroupView,
  cells: string[]
) => {
  client.setQueryData(queryKey, optimistic(confirmed, cells), { updatedAt });
};

const commitResult = async (
  client: QueryClient,
  queryKey: Options["queryKey"],
  updatedAt: number,
  confirmed: GroupView,
  outcome: MatrixSuccess | null
) => {
  if (outcome === null) {
    client.setQueryData(queryKey, confirmed, { updatedAt });

    return;
  }

  client.setQueryData(
    queryKey,
    reconcile(confirmed, outcome.allowed),
    setDataOptions(outcome.status === "changed" ? undefined : updatedAt)
  );

  if (outcome.status === "changed") {
    await client.invalidateQueries({ exact: true, queryKey });
  }
};

export const writePermissionGroup = async (
  client: QueryClient,
  options: Options,
  scope: PermissionScope,
  group: Group,
  cells: string[]
) => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  const key = groupParam(group);

  if (locks.has(key)) {
    return writeFailure(
      key,
      cells,
      "Wait for the current permission save to finish."
    );
  }

  locks.add(key);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<GroupView>(queryKey);
  const confirmed = previous?.data;
  const isCurrent = confirmedView(client, filter, entry);

  if (confirmed !== undefined && previous !== undefined && isCurrent) {
    applyOptimistic(client, queryKey, previous.dataUpdatedAt, confirmed, cells);
  }

  const result = await settle(
    async () => await sendAction(group, cells, scope.assignmentId)
  );

  if (confirmed !== undefined && previous !== undefined && isCurrent) {
    const outcome =
      result.ok && result.value.ok ? (result.value.result ?? null) : null;

    await commitResult(
      client,
      queryKey,
      previous.dataUpdatedAt,
      confirmed,
      outcome
    );
  }

  locks.delete(key);

  if (!result.ok) {
    return writeFailure(
      key,
      cells,
      "Could not confirm the permission change. Reopen the matrix before trying again."
    );
  }

  return result.value;
};
