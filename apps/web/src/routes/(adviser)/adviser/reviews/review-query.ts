/**
 * The review queue read and write policy.
 *
 * SvelteKit `load` owns the first render. TanStack Query owns the interactive
 * refresh, keyed by the actor and the role assignment. The filter lives in the
 * URL and never enters the key, so a filter change reuses the one queue read.
 * Writes cancel the read, apply a pending row, reconcile the authoritative row,
 * and restore the snapshot when the server refuses the change. An identical
 * value leaves the cache untouched and never refetches.
 */
import { applyAction, deserialize } from "$app/forms";
import { invalidateAll } from "$app/navigation";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

import type { ReviewQueuePayload } from "./queue.js";

export interface ReviewScope {
  assignmentId: string;
  role: string;
  userId: string;
}

/** Same-scope writes are single-flight, so a snapshot stays exclusive. */
const activeWrites = new WeakMap<QueryClient, Set<string>>();

export const reviewQueueOptions = (
  client: QueryClient,
  scope: ReviewScope,
  initialData: ReviewQueuePayload
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<ReviewQueuePayload> => {
      const response = await fetch(`/adviser/reviews/queue?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the review queue. Reopen Reviews.");
      }
      return response.json();
    },
    queryKey: [
      "adviser",
      "review-queue",
      scope.userId,
      scope.role,
      scope.assignmentId,
    ],
    refetchOnMount: () => !activeWrites.get(client)?.has(scope.assignmentId),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

/** The case that a write touches. A case that is not cached stays untouched. */
export interface CaseChange {
  focusId: string;
  /** The label and tone that a pending change shows in the queue. */
  pendingLabel: string;
  /** A changed write removes the case from the waiting queue. */
  removeOnSuccess: boolean;
}

export interface CaseWrite {
  action: string;
  assignmentId: string;
  change: CaseChange;
  values: Record<string, string>;
}

export interface CaseOutcome {
  changed: boolean;
  error?: string;
  notice?: string;
}

type WriteResult =
  | { ok: true; outcome: CaseOutcome }
  | { ok: false; error: string };

const sendCaseAction = async (write: CaseWrite): Promise<WriteResult> => {
  const body = new URLSearchParams({
    ...write.values,
    assignment: write.assignmentId,
  });
  const response = await fetch(`?/${write.action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<
    { changed?: boolean; notice?: string },
    Record<string, unknown>
  >(await response.text());
  if (result.type === "error" || result.type === "redirect") {
    await applyAction(result);
    return {
      error: "Could not save the decision. Reopen the case.",
      ok: false,
    };
  }
  await applyAction(result);
  const data = (result.data ?? {}) as Record<string, unknown>;
  if (result.type === "failure") {
    const message =
      typeof data["message"] === "string"
        ? data["message"]
        : "Check the marked fields. Nothing was saved.";
    return { error: message, ok: false };
  }
  const changed = data["changed"] !== false;
  if (changed) {
    // The case screen reads its own load. A confirmed change refreshes it, as
    // the enhanced native form did before the migration.
    await invalidateAll();
  }
  return {
    ok: true,
    outcome: {
      changed,
      notice: typeof data["notice"] === "string" ? data["notice"] : undefined,
    },
  };
};

const pending = (payload: ReviewQueuePayload, change: CaseChange) => {
  let found = false;
  const items = payload.items.map((item) => {
    if (item.focusId !== change.focusId) {
      return item;
    }
    found = true;
    return {
      ...item,
      stateLabel: change.pendingLabel,
      tone: "neutral" as const,
    };
  });
  return found ? { ...payload, items } : payload;
};

const reconcile = (
  payload: ReviewQueuePayload,
  change: CaseChange,
  changed: boolean
): ReviewQueuePayload => {
  if (!changed || !change.removeOnSuccess) {
    return payload;
  }
  const items = payload.items.filter((item) => item.focusId !== change.focusId);
  if (items.length === payload.items.length) {
    return payload;
  }
  const counts = {
    ...payload.counts,
    all: Math.max(0, payload.counts.all - 1),
  };
  if (change.focusId.startsWith("review-folders-")) {
    counts.folders = Math.max(0, counts.folders - 1);
  } else if (change.focusId.startsWith("review-war-")) {
    counts.war = Math.max(0, counts.war - 1);
  } else if (change.focusId.startsWith("review-narratives-")) {
    counts.narratives = Math.max(0, counts.narratives - 1);
  }
  return { ...payload, counts, items };
};

/**
 * Write one case and keep the queue honest. The queue is only touched when it
 * holds the case. A refused write restores the exact snapshot. A no-op leaves
 * the confirmed row and does not start a refetch.
 */
export const writeReviewCase = async (
  client: QueryClient,
  options: ReturnType<typeof reviewQueueOptions>,
  scope: ReviewScope,
  write: CaseWrite
): Promise<WriteResult> => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(scope.assignmentId)) {
    return { error: "Wait for the current decision to finish.", ok: false };
  }
  locks.add(scope.assignmentId);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<ReviewQueuePayload>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    Boolean(entry) && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    const next = pending(confirmed, write.change);
    if (next !== confirmed) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await settle(() => sendCaseAction(write));
  if (confirmed && stillCurrent()) {
    if (result.ok && result.value.ok) {
      const { changed } = result.value.outcome;
      client.setQueryData(
        queryKey,
        reconcile(confirmed, write.change, changed),
        { updatedAt: changed ? undefined : previous.dataUpdatedAt }
      );
      if (changed) {
        await client.invalidateQueries(filter);
      }
    } else {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }
  locks.delete(scope.assignmentId);
  return result.ok
    ? result.value
    : { error: "Could not confirm the decision. Reopen the case.", ok: false };
};
