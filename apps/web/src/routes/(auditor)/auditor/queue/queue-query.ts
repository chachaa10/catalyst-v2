import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { ReviewRequestRow } from "#lib/ojt/views.js";

import type { ReviewScope } from "./[id]/review.js";

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const isReviewRequestRow = (value: unknown): value is ReviewRequestRow => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const fields = new Map(Object.entries(value));

  return (
    (fields.get("auditorName") === null ||
      typeof fields.get("auditorName") === "string") &&
    typeof fields.get("claimedByMe") === "boolean" &&
    typeof fields.get("companyName") === "string" &&
    typeof fields.get("id") === "string" &&
    (fields.get("kind") === "company" ||
      fields.get("kind") === "representative") &&
    typeof fields.get("kindLabel") === "string" &&
    (fields.get("latestRevision") === null ||
      typeof fields.get("latestRevision") === "number") &&
    typeof fields.get("status") === "string" &&
    typeof fields.get("submittedAt") === "string"
  );
};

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
  activeWrites.get(client)?.has(key) !== true;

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
    queryFn: async ({ signal }) => {
      const response = await fetch(`/auditor/queue/requests?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the review queue. Reopen the queue to check it."
        );
      }

      const payload: unknown = await response.json();

      if (!Array.isArray(payload) || !payload.every(isReviewRequestRow)) {
        throw new Error(
          "Could not refresh the review queue. Reopen the queue to check it."
        );
      }

      return payload;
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
