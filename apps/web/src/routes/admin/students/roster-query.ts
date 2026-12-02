import type { StudentRow } from "@catalyst-v2/core/students";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { writeCached } from "../terms/form-action.js";

export interface RosterScope {
  userId: string;
  role: string;
  assignmentId: string;
}

interface AccountBatch {
  rows: { studentId: string }[];
  created: number;
}

export const rosterOptions = (
  scope: RosterScope,
  initialData: StudentRow[]
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<StudentRow[]> => {
      const response = await fetch(`/admin/students/roster?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the roster. Reopen Students.");
      }
      return response.json();
    },
    queryKey: ["students", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

/** Mark selected rows with a pending account, then reconcile from the batch. */
export const createAccounts = (
  client: QueryClient,
  options: ReturnType<typeof rosterOptions>,
  profileIds: string[]
) =>
  writeCached<StudentRow[]>(
    client,
    "students:accounts",
    "?/createAccounts",
    { profileIds },
    {
      optimistic: (rows) => {
        const selected = new Set(profileIds);
        return rows.map((row) =>
          selected.has(row.id) && row.accountState === "none"
            ? { ...row, accountState: "active" as const }
            : row
        );
      },
      reconcile: (rows, data) => {
        if (data?.["unchanged"] === true) {
          return null;
        }
        const batch = data?.["batch"] as AccountBatch | undefined;
        if (!batch || batch.created === 0) {
          return null;
        }
        const created = new Set(batch.rows.map((row) => row.studentId));
        if (created.size === 0) {
          return null;
        }
        return rows.map((row) =>
          created.has(row.studentId)
            ? { ...row, accountState: "active" as const }
            : row
        );
      },
      queryKey: options.queryKey,
    }
  );
