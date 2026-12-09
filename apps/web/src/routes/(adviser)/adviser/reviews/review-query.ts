import { applyAction, deserialize } from "$app/forms";
import { refreshAll } from "$app/navigation";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import type { Settled } from "#lib/settle.ts";
import { settle } from "#lib/settle.ts";

import type { ReviewQueuePayload } from "./queue.js";

const reviewQueueSchema = z.looseObject({
  counts: z.object({
    all: z.number(),
    folders: z.number(),
    narratives: z.number(),
    war: z.number(),
  }),
  failures: z.array(z.string()),
  items: z.array(z.looseObject({ focusId: z.string() })),
  status: z.string(),
  total: z.number(),
});

const isReviewQueuePayload = (value: unknown): value is ReviewQueuePayload =>
  reviewQueueSchema.safeParse(value).success;

export interface ReviewScope {
  assignmentId: string;
  role: string;
  userId: string;
}

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

export const reviewQueueOptions = (
  client: QueryClient,
  scope: ReviewScope,
  initialData: ReviewQueuePayload
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/adviser/reviews/queue?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the review queue. Reopen Reviews.");
      }

      const data: unknown = await response.json();

      if (!isReviewQueuePayload(data)) {
        throw new Error("Could not refresh the review queue. Reopen Reviews.");
      }

      return data;
    },
    queryKey: [
      "adviser",
      "review-queue",
      scope.userId,
      scope.role,
      scope.assignmentId,
    ],
    refetchOnMount: () =>
      activeWrites.get(client)?.has(scope.assignmentId) !== true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export interface CaseChange {
  focusId: string;

  pendingLabel: string;

  removeOnSuccess: boolean;
}

export interface CaseWrite {
  action: string;
  assignmentId: string;
  change: CaseChange;
  values: Record<string, string>;
}

const actionDataSchema = z.looseObject({
  changed: z.boolean().optional(),
  message: z.string().optional(),
  notice: z.string().optional(),
});

type CaseSendResult =
  | { readonly error: string; readonly ok: false }
  | {
      readonly ok: true;
      readonly outcome: { changed: boolean; notice?: string | undefined };
    };

const sendCaseAction = async (write: CaseWrite) => {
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
    z.infer<typeof actionDataSchema>
  >(await response.text());

  if (result.type === "error" || result.type === "redirect") {
    await applyAction(result);

    return {
      error: "Could not save the decision. Reopen the case.",
      ok: false,
    } satisfies CaseSendResult;
  }

  await applyAction(result);
  const data = actionDataSchema.parse(result.data ?? {});

  if (result.type === "failure") {
    return {
      error: data.message ?? "Check the marked fields. Nothing was saved.",
      ok: false,
    } satisfies CaseSendResult;
  }

  const changed = data.changed !== false;

  if (changed) {
    await refreshAll();
  }

  return {
    ok: true,
    outcome: { changed, notice: data.notice },
  } satisfies CaseSendResult;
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
) => {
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

type CaseQuery = ReturnType<typeof reviewQueueOptions>;

const claimWrite = (client: QueryClient, key: string) => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);

  if (locks.has(key)) {
    return false;
  }

  locks.add(key);

  return true;
};

const captureView = async (
  client: QueryClient,
  queryKey: CaseQuery["queryKey"]
) => {
  const filter = { exact: true, queryKey } as const;
  const entry = client.getQueryCache().find(filter);

  await client.cancelQueries(filter);
  const previous = client.getQueryState<ReviewQueuePayload>(queryKey);

  return {
    confirmed: previous?.data,
    filter,
    isCurrent: () =>
      Boolean(entry) && client.getQueryCache().find(filter) === entry,
    previous,
  };
};

type CaseView = Awaited<ReturnType<typeof captureView>>;

const applyPending = (
  client: QueryClient,
  queryKey: CaseQuery["queryKey"],
  view: CaseView,
  change: CaseChange
) => {
  if (!view.confirmed || !view.previous || !view.isCurrent()) {
    return;
  }

  const next = pending(view.confirmed, change);

  if (next !== view.confirmed) {
    client.setQueryData(
      queryKey,
      next,
      setDataOptions(view.previous.dataUpdatedAt)
    );
  }
};

const applyResult = async (
  client: QueryClient,
  queryKey: CaseQuery["queryKey"],
  view: CaseView,
  change: CaseChange,
  result: Settled<CaseSendResult>
) => {
  if (!view.confirmed || !view.previous || !view.isCurrent()) {
    return;
  }

  if (result.ok && result.value.ok) {
    const { changed } = result.value.outcome;

    client.setQueryData(
      queryKey,
      reconcile(view.confirmed, change, changed),
      setDataOptions(changed ? undefined : view.previous.dataUpdatedAt)
    );

    if (changed) {
      await client.invalidateQueries(view.filter);
    }

    return;
  }

  client.setQueryData(
    queryKey,
    view.confirmed,
    setDataOptions(view.previous.dataUpdatedAt)
  );
};

export const writeReviewCase = async (
  client: QueryClient,
  options: CaseQuery,
  scope: ReviewScope,
  write: CaseWrite
) => {
  if (!claimWrite(client, scope.assignmentId)) {
    return { error: "Wait for the current decision to finish.", ok: false };
  }

  const { queryKey } = options;
  const view = await captureView(client, queryKey);

  applyPending(client, queryKey, view, write.change);

  const result = await settle(async () => await sendCaseAction(write));

  await applyResult(client, queryKey, view, write.change, result);

  activeWrites.get(client)?.delete(scope.assignmentId);

  return result.ok
    ? result.value
    : ({
        error: "Could not confirm the decision. Reopen the case.",
        ok: false,
      } satisfies CaseSendResult);
};
