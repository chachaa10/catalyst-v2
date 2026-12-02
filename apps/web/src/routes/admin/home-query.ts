import { queryOptions } from "@tanstack/svelte-query";

import type { AdminHomeView } from "./home-view.js";

export interface HomeScope {
  assignmentId: string;
  role: string;
  userId: string;
}

/**
 * The load seeds the first render. Query owns interactive refreshes only.
 * Fresh for one minute, retained for five, private to the actor and the
 * assignment. No refetch on mount while the seed is fresh, no cross-user key.
 */
export const adminHomeOptions = (
  scope: HomeScope,
  initialData: AdminHomeView
) =>
  queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<AdminHomeView> => {
      const response = await fetch("/admin/home", {
        headers: { accept: "application/json" },
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the queues. Reopen Home.");
      }
      return response.json();
    },
    queryKey: ["admin-home", scope.userId, scope.role, scope.assignmentId],
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
