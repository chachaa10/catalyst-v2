import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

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
    queryFn: async ({ signal }): Promise<GroupView> => {
      const response = await fetch(`/admin/permissions/group?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the permission group. Reopen the matrix."
        );
      }
      return response.json();
    },
    queryKey: [
      "permissions",
      scope.userId,
      scope.role,
      scope.assignmentId,
      group.kind,
      group.value,
    ],
    refetchOnMount: () => !activeWrites.get(client)?.has(groupParam(group)),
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
): Promise<WriteResult> => {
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
  const result = deserialize<
    MatrixSuccess & Record<string, unknown>,
    MatrixFailure & Record<string, unknown>
  >(await response.text());
  if (result.type === "success" && result.data) {
    return { ok: true, result: result.data };
  }
  if (result.type === "failure" && result.data) {
    return { ok: false, failure: result.data };
  }
  if (result.type === "redirect") {
    await applyAction(result);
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

const withAllowed = (view: GroupView, allowed: Set<string>): GroupView => {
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

/**
 * Writes to one group are single-flight. The cache snapshot is exclusive, so
 * a failed older save cannot roll back a newer successful save.
 */
export const writePermissionGroup = async (
  client: QueryClient,
  options: Options,
  scope: PermissionScope,
  group: Group,
  cells: string[]
): Promise<WriteResult> => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  const key = groupParam(group);
  if (locks.has(key)) {
    return {
      ok: false,
      failure: {
        error: "Wait for the current permission save to finish.",
        group: key,
        status: "failure",
        values: cells,
      },
    };
  }
  locks.add(key);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<GroupView>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    Boolean(entry) && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    const next = optimistic(confirmed, cells);
    if (next !== confirmed) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await settle(() =>
    sendAction(group, cells, scope.assignmentId)
  );
  if (confirmed && stillCurrent()) {
    if (result.ok && result.value.ok) {
      const { allowed, status } = result.value.result;
      client.setQueryData(queryKey, reconcile(confirmed, allowed), {
        updatedAt: status === "changed" ? undefined : previous.dataUpdatedAt,
      });
      if (status === "changed") {
        await client.invalidateQueries(filter);
      }
    } else {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }
  locks.delete(key);
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: {
          error:
            "Could not confirm the permission change. Reopen the matrix before trying again.",
          group: key,
          status: "failure",
          values: cells,
        },
      };
};
