import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { ReviewRequestRow } from "#lib/ojt/views.js";

import type { ReviewScope } from "./[id]/review.js";

/**
 * The queue is owned by the SvelteKit load on first render. Query keeps the
 * interactive copy. One browser cache entry per actor, role, assignment, and
 * search. Private data never leaves this actor.
 */
const activeWrites = new WeakMap<QueryClient, Set<string>>();

export const holdWrite = (client: QueryClient, key: string) => {
  const keys = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, keys);
  keys.add(key);
};

export const releaseWrite = (client: QueryClient, key: string) => {
  activeWrites.get(client)?.delete(key);
};

export const hasWrite = (client: QueryClient, key: string) =>
  Boolean(activeWrites.get(client)?.has(key));

const refetchOnMount = (client: QueryClient, key: string) => () =>
  !activeWrites.get(client)?.has(key);

export const auditorQueueOptions = (
  client: QueryClient,
  scope: ReviewScope,
  search: string,
  initialRows: ReviewRequestRow[]
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    search,
  });
  const key = JSON.stringify([
    "auditor-queue",
    scope.userId,
    scope.role,
    scope.assignmentId,
    search,
  ]);
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData: initialRows,
    queryFn: async ({ signal }): Promise<ReviewRequestRow[]> => {
      const response = await fetch(`/auditor/queue/requests?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the review queue. Reopen the queue to check it."
        );
      }
      return (await response.json()) as ReviewRequestRow[];
    },
    queryKey: [
      "auditor-queue",
      scope.userId,
      scope.role,
      scope.assignmentId,
      search,
    ],
    refetchOnMount: refetchOnMount(client, key),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};
