import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import type { ReviewRequestDetail, ReviewRequestRow } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";
import type { auditorQueueOptions } from "@/routes/(auditor)/auditor/queue/queue-query.js";
import {
  hasWrite,
  holdWrite,
  releaseWrite,
} from "@/routes/(auditor)/auditor/queue/queue-query.js";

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

const pendingWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const reviewDetailPayloadSchema = z.object({
  canClaim: z.boolean(),
  canDecide: z.boolean(),
  canDeclareConflict: z.boolean(),
  evidence: z.array(z.unknown()),
  history: z.array(z.unknown()),
  id: z.string(),
  legalName: z.string(),
});

const isReviewDetail = (value: unknown): value is ReviewRequestDetail =>
  reviewDetailPayloadSchema.safeParse(value).success;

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
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/auditor/queue/${encodeURIComponent(caseId)}/detail?${params}`,
        { signal }
      );

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the review request. Reopen the request to check it."
        );
      }

      const payload: unknown = await response.json();

      if (!isReviewDetail(payload)) {
        throw new Error(
          "Could not refresh the review request. Reopen the request to check it."
        );
      }

      return payload;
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
  [key: string]:
    | DecideValues
    | ReviewFieldErrors
    | ReviewOutcome
    | string
    | undefined;
  code?: string;
  fieldErrors?: ReviewFieldErrors;
  message?: string;
  notice?: string;
  outcome?: ReviewOutcome;
  values?: DecideValues;
}

const reviewKindSchema = z.enum(["company", "representative"]);

const reviewStatusSchema = z.enum([
  "draft",
  "in_review",
  "approved",
  "rejected",
  "returned",
]);

type DetailLike = Omit<ReviewRequestDetail, "kind" | "status"> & {
  kind: string;
  status: string;
};

type RowLike = Omit<ReviewRequestRow, "kind" | "status"> & {
  kind: string;
  status: string;
};

const detailOf = (value: DetailLike) => {
  const kind = reviewKindSchema.safeParse(value.kind);
  const status = reviewStatusSchema.safeParse(value.status);

  if (!kind.success || !status.success) {
    return null;
  }

  const detail: ReviewRequestDetail = {
    ...value,
    kind: kind.data,
    status: status.data,
  };

  return detail;
};

const rowsOf = (value: RowLike[]) => {
  const rows: ReviewRequestRow[] = [];

  for (const row of value) {
    const kind = reviewKindSchema.safeParse(row.kind);
    const status = reviewStatusSchema.safeParse(row.status);

    if (!kind.success || !status.success) {
      return null;
    }

    rows.push({ ...row, kind: kind.data, status: status.data });
  }

  return rows;
};

const reviewFailureSchema = z.object({
  code: z.string(),
  error: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  values: z
    .object({
      assignment: z.string(),
      decision: z.enum(["approved", "rejected", "returned"]),
      expectedRevision: z.string(),
      reason: z.string(),
      requestId: z.string(),
    })
    .optional(),
});

const reviewFailureOf = (failure: z.infer<typeof reviewFailureSchema>) => {
  const result: ReviewFailure = {
    code: failure.code,
    error: failure.error,
  };

  if (failure.fieldErrors !== undefined) {
    result.fieldErrors = failure.fieldErrors;
  }

  if (failure.values !== undefined) {
    result.values = failure.values;
  }

  return result;
};

const resultOf = (value: Awaited<ReturnType<typeof sendAction>>) => {
  if ("outcome" in value && value.outcome !== undefined) {
    return { ok: true, outcome: value.outcome } satisfies ReviewResult;
  }

  if ("failure" in value) {
    const parsed = reviewFailureSchema.safeParse(value.failure);

    if (parsed.success) {
      return {
        ok: false,
        failure: reviewFailureOf(parsed.data),
      } satisfies ReviewResult;
    }
  }

  return {
    ok: false,
    failure: {
      code: "INTERNAL",
      error: "Could not confirm the review change. Reopen the request.",
    } satisfies ReviewFailure,
  } satisfies ReviewResult;
};

const sendAction = async (write: ReviewAction, scope: ReviewScope) => {
  const values = Object.fromEntries(
    Object.entries(write.values).map(([name, value]) => [name, value])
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

  const result = deserialize<{ outcome?: ReviewOutcome }, ActionData>(
    await response.text()
  );

  if (result.type === "success" && result.data?.outcome) {
    return { ok: true, outcome: result.data.outcome };
  }

  if (result.type === "failure" && result.data) {
    return failureResult(result.data);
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

const failureResult = (data: ActionData) => {
  if (data.outcome?.status === "unchanged") {
    return { ok: true, outcome: data.outcome } satisfies ReviewResult;
  }

  const failure: ReviewFailure = {
    code: data.code ?? "VALIDATION",
    error: data.message ?? "Could not save the review change. Try again.",
  };

  if (data.fieldErrors !== undefined) {
    failure.fieldErrors = data.fieldErrors;
  }

  if (data.values !== undefined) {
    failure.values = data.values;
  }

  return { ok: false, failure } satisfies ReviewResult;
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
    const next = detailOf(optimisticDetail(confirmedDetail, write, scope));

    if (next !== null && next !== confirmedDetail) {
      client.setQueryData(detailOptions.queryKey, next, {
        updatedAt: detailState?.dataUpdatedAt,
      });
    }
  }

  if (confirmedQueue && snap.queueStillCurrent()) {
    const next = rowsOf(optimisticQueue(confirmedQueue, write, scope));

    if (next !== null && next !== confirmedQueue) {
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
    const next = outcome
      ? detailOf(reconcileDetail(confirmedDetail, outcome, scope))
      : confirmedDetail;

    client.setQueryData(
      detailOptions.queryKey,
      next ?? confirmedDetail,
      setDataOptions(detailUpdatedAt)
    );
  }

  if (confirmedQueue && snap.queueStillCurrent()) {
    const next = outcome
      ? rowsOf(reconcileQueue(confirmedQueue, write, outcome))
      : confirmedQueue;

    client.setQueryData(
      queueOptions.queryKey,
      next ?? confirmedQueue,
      setDataOptions(queueUpdatedAt)
    );
  }
};

export const writeReview = async (
  client: QueryClient,
  detailOptions: DetailOptions,
  queueOptions: QueueOptions,
  scope: ReviewScope,
  caseId: string,
  write: ReviewAction
) => {
  const detailKey = JSON.stringify(detailOptions.queryKey);
  const queueKey = JSON.stringify(queueOptions.queryKey);
  const lock = `${scope.userId}:${caseId}`;

  if (pendingWrites.get(client)?.has(lock) === true) {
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

  const result = await settle(async () => await sendAction(write, scope));

  const outcome =
    result.ok && "outcome" in result.value && result.value.outcome !== undefined
      ? result.value.outcome
      : null;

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

  return resultOf(
    result.ok
      ? result.value
      : {
          ok: false,
          failure: {
            code: "INTERNAL",
            error:
              "Could not confirm the review change. Reopen the request before trying again.",
          },
        }
  );
};

const snapFilter = (options: { queryKey: readonly unknown[] }) => ({
  exact: true,
  queryKey: options.queryKey,
});
