import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { ReviewRequestDetail, ReviewRequestRow } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";

import type { auditorQueueOptions } from "../queue-query.js";
import { hasWrite, holdWrite, releaseWrite } from "../queue-query.js";
import type {
  ReviewAction,
  ReviewFailure,
  ReviewOutcome,
  ReviewResult,
  ReviewScope,
} from "./review.js";
import {
  optimisticDetail,
  optimisticQueue,
  reconcileDetail,
  reconcileQueue,
} from "./review.js";
import type { DecideValues, ReviewFieldErrors } from "./schema.js";

/** Writes in flight. A write owns its cache entry until it reconciles. */
const pendingWrites = new WeakMap<QueryClient, Set<string>>();

export const reviewDetailOptions = (
  client: QueryClient,
  scope: ReviewScope,
  caseId: string,
  initialData: ReviewRequestDetail
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  const key = JSON.stringify([
    "auditor-review",
    scope.userId,
    scope.role,
    scope.assignmentId,
    caseId,
  ]);
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<ReviewRequestDetail> => {
      const response = await fetch(
        `/auditor/queue/${encodeURIComponent(caseId)}/detail?${params}`,
        { signal }
      );
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the review request. Reopen the request to check it."
        );
      }
      return (await response.json()) as ReviewRequestDetail;
    },
    queryKey: [
      "auditor-review",
      scope.userId,
      scope.role,
      scope.assignmentId,
      caseId,
    ],
    refetchOnMount: () => !hasWrite(client, key),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

interface ActionData {
  code?: string;
  fieldErrors?: ReviewFieldErrors;
  message?: string;
  notice?: string;
  outcome?: ReviewOutcome;
  values?: DecideValues;
}

const sendAction = async (
  write: ReviewAction,
  scope: ReviewScope
): Promise<ReviewResult> => {
  const values = Object.fromEntries(
    Object.entries(write.values).map(([name, value]) => [name, String(value)])
  );
  const body = new URLSearchParams({
    ...values,
    assignment: scope.assignmentId,
  });
  const response = await fetch(`?/${write.action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<
    { outcome?: ReviewOutcome },
    Record<string, unknown>
  >(await response.text());
  if (result.type === "success" && result.data?.outcome) {
    return { ok: true, outcome: result.data.outcome };
  }
  if (result.type === "failure" && result.data) {
    return failureResult(result.data as ActionData);
  }
  if (result.type === "redirect") {
    await applyAction(result);
  }
  return {
    ok: false,
    failure: {
      code: "INTERNAL",
      error: "Could not confirm the review change. Reopen the request.",
    },
  };
};

const failureResult = (data: ActionData): ReviewResult => {
  if (data.outcome?.status === "unchanged") {
    return { ok: true, outcome: data.outcome };
  }
  const failure: ReviewFailure = {
    code: data.code ?? "VALIDATION",
    error: data.message ?? "Could not save the review change. Try again.",
    fieldErrors: data.fieldErrors,
    values: data.values,
  };
  return { ok: false, failure };
};

type DetailOptions = ReturnType<typeof reviewDetailOptions>;
type QueueOptions = ReturnType<typeof auditorQueueOptions>;

const snapshot = (
  client: QueryClient,
  detailOptions: DetailOptions,
  queueOptions: QueueOptions
) => {
  const detailFilter = { exact: true, queryKey: detailOptions.queryKey };
  const queueFilter = { exact: true, queryKey: queueOptions.queryKey };
  const detailState = client.getQueryState<ReviewRequestDetail>(
    detailOptions.queryKey
  );
  const queueState = client.getQueryState<ReviewRequestRow[]>(
    queueOptions.queryKey
  );
  const detailEntry = client.getQueryCache().find(detailFilter);
  const queueEntry = client.getQueryCache().find(queueFilter);
  return {
    detailFilter,
    detailState,
    queueFilter,
    queueState,
    queueStillCurrent: () =>
      Boolean(
        queueEntry && client.getQueryCache().find(queueFilter) === queueEntry
      ),
    stillCurrent: () =>
      Boolean(
        detailEntry && client.getQueryCache().find(detailFilter) === detailEntry
      ),
  };
};

type Snapshot = ReturnType<typeof snapshot>;

const applyOptimistic = (
  client: QueryClient,
  detailOptions: DetailOptions,
  queueOptions: QueueOptions,
  snap: Snapshot,
  write: ReviewAction,
  scope: ReviewScope
) => {
  const { detailState, queueState } = snap;
  const confirmedDetail = detailState?.data;
  const confirmedQueue = queueState?.data;
  if (confirmedDetail && snap.stillCurrent()) {
    const next = optimisticDetail(confirmedDetail, write, scope);
    if (next !== confirmedDetail) {
      client.setQueryData(detailOptions.queryKey, next, {
        updatedAt: detailState?.dataUpdatedAt,
      });
    }
  }
  if (confirmedQueue && snap.queueStillCurrent()) {
    const next = optimisticQueue(confirmedQueue, write, scope);
    if (next !== confirmedQueue) {
      client.setQueryData(queueOptions.queryKey, next, {
        updatedAt: queueState?.dataUpdatedAt,
      });
    }
  }
};

const settleCaches = (
  client: QueryClient,
  detailOptions: DetailOptions,
  queueOptions: QueueOptions,
  snap: Snapshot,
  write: ReviewAction,
  outcome: ReviewOutcome | null,
  scope: ReviewScope
) => {
  const { detailState, queueState } = snap;
  const confirmedDetail = detailState?.data;
  const confirmedQueue = queueState?.data;
  const unchanged = outcome?.status === "unchanged";
  const detailUpdatedAt =
    unchanged || !outcome ? detailState?.dataUpdatedAt : undefined;
  const queueUpdatedAt =
    unchanged || !outcome ? queueState?.dataUpdatedAt : undefined;
  if (confirmedDetail && snap.stillCurrent()) {
    client.setQueryData(
      detailOptions.queryKey,
      outcome
        ? reconcileDetail(confirmedDetail, outcome, scope)
        : confirmedDetail,
      { updatedAt: detailUpdatedAt }
    );
  }
  if (confirmedQueue && snap.queueStillCurrent()) {
    client.setQueryData(
      queueOptions.queryKey,
      outcome ? reconcileQueue(confirmedQueue, write, outcome) : confirmedQueue,
      { updatedAt: queueUpdatedAt }
    );
  }
};

/**
 * One write per request at a time. Cancel in-flight reads, apply the predicted
 * copy to the detail and the queue, then reconcile from the action result.
 * A no-op returns to the snapshot without a refetch. A failed write rolls back.
 */
export const writeReview = async (
  client: QueryClient,
  detailOptions: DetailOptions,
  queueOptions: QueueOptions,
  scope: ReviewScope,
  caseId: string,
  write: ReviewAction
): Promise<ReviewResult> => {
  const detailKey = JSON.stringify(detailOptions.queryKey);
  const queueKey = JSON.stringify(queueOptions.queryKey);
  const lock = `${scope.userId}:${caseId}`;
  if (pendingWrites.get(client)?.has(lock)) {
    return {
      ok: false,
      failure: {
        code: "CONFLICT",
        error: "Wait for the current review change to finish.",
      },
    };
  }
  holdWrite(client, detailKey);
  holdWrite(client, queueKey);
  const locks = pendingWrites.get(client) ?? new Set<string>();
  pendingWrites.set(client, locks);
  locks.add(lock);

  await client.cancelQueries(snapFilter(detailOptions));
  await client.cancelQueries(snapFilter(queueOptions));
  const snap = snapshot(client, detailOptions, queueOptions);
  applyOptimistic(client, detailOptions, queueOptions, snap, write, scope);

  const result = await settle(() => sendAction(write, scope));
  const outcome = result.ok && result.value.ok ? result.value.outcome : null;
  settleCaches(
    client,
    detailOptions,
    queueOptions,
    snap,
    write,
    outcome,
    scope
  );
  if (outcome && outcome.status !== "unchanged") {
    await client.invalidateQueries(snapFilter(detailOptions));
    await client.invalidateQueries(snapFilter(queueOptions));
  }

  releaseWrite(client, detailKey);
  releaseWrite(client, queueKey);
  locks.delete(lock);
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: {
          code: "INTERNAL",
          error:
            "Could not confirm the review change. Reopen the request before trying again.",
        },
      };
};

const snapFilter = (options: { queryKey: readonly unknown[] }) => ({
  exact: true,
  queryKey: options.queryKey,
});
