import { applyAction, deserialize } from "$app/forms";
import type { ActionResult } from "$app/forms";
import type { QueryClient, QueryKey } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

/**
 * Route-local bridge from a TanStack form to a SvelteKit action.
 * The form action stays the server source of truth. The native form still posts
 * without JavaScript. With JavaScript this helper posts the same fields and
 * hands the deserialized result back to the caller.
 */
export type ActionValues = object;

/** TanStack field errors are typed as never until a validator has run. */
export const fieldMessages = (errors: unknown): string[] =>
  (Array.isArray(errors) ? errors : [])
    .map((entry) =>
      typeof entry === "object" && entry !== null && "message" in entry
        ? String(entry.message)
        : ""
    )
    .filter((message) => message !== "");

export const postAction = async (
  action: string,
  values: ActionValues,
  apply = false
): Promise<ActionResult | null> => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(
    values as Record<string, unknown>
  )) {
    if (value === null || value === undefined) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        body.append(key, String(item));
      }
      continue;
    }
    body.set(key, String(value));
  }

  const sent = await settle(async () => {
    const response = await fetch(action, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize(await response.text());
  });
  if (!sent.ok) {
    return null;
  }
  if (sent.value.type === "redirect" || apply) {
    await applyAction(sent.value);
  }
  return sent.value;
};

/**
 * Post a TanStack form to its action and return the failure text. A null result
 * means success or a redirect. Pass `apply` when the page reads its `form`
 * prop for notices or a staged result.
 */
export const submitValues = async (
  action: string,
  values: ActionValues,
  apply = true
): Promise<string | null> => {
  const result = await postAction(action, values, apply);
  if (!result) {
    return "Could not save. Reopen the page and try again.";
  }
  if (result.type === "failure" || result.type === "error") {
    const data =
      result.type === "failure"
        ? (result.data as { error?: unknown; message?: unknown } | undefined)
        : undefined;
    if (typeof data?.error === "string" && data.error !== "") {
      return data.error;
    }
    if (typeof data?.message === "string" && data.message !== "") {
      return data.message;
    }
    return "Could not save. Try again.";
  }
  return null;
};

/** The shape that every route-local TanStack form reads from the action. */
export interface FormError<V> {
  error: string | null;
  errors?: Partial<Record<keyof V, string[]>>;
  values?: V;
}

export interface CacheWrite<T> {
  /** The query key that holds the list affected by the write. */
  queryKey: QueryKey;
  /** The optimistic change. Return the same object to skip a no-op. */
  optimistic: (current: T) => T;
  /**
   * Reconcile from the action result. Return null when the server confirms an
   * unchanged value, so the write leaves the cache untouched.
   */
  reconcile: (
    snapshot: T,
    data: Record<string, unknown> | undefined
  ) => T | null;
}

interface WriteOutcome {
  ok: boolean;
  data?: Record<string, unknown>;
  failure?: Record<string, unknown>;
  error?: string;
}

const activeWrites = new WeakMap<QueryClient, Set<string>>();

/**
 * Cancel the affected read, apply an optimistic change, then reconcile or roll
 * back. One lock per scope makes the snapshot exclusive, so a slow response
 * cannot erase a newer save. A confirmed no-op never invalidates the query.
 */
export const writeCached = async <T>(
  client: QueryClient,
  lockKey: string,
  action: string,
  values: ActionValues,
  plan: CacheWrite<T>
): Promise<WriteOutcome> => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(lockKey)) {
    return { error: "Wait for the current change to finish.", ok: false };
  }
  locks.add(lockKey);

  const filter = { exact: true, queryKey: plan.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<T>(plan.queryKey);
  const snapshot = previous?.data;
  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;

  if (snapshot !== undefined && stillCurrent()) {
    const next = plan.optimistic(snapshot);
    if (next !== snapshot) {
      client.setQueryData(plan.queryKey, next, {
        updatedAt: previous?.dataUpdatedAt,
      });
    }
  }

  const result = await postAction(action, values);
  if (snapshot !== undefined && stillCurrent()) {
    await settleCache(client, plan, snapshot, previous, result);
  }

  locks.delete(lockKey);
  return resultOf(result);
};

/** Apply the confirmed value or roll the optimistic change back. */
const settleCache = async <T>(
  client: QueryClient,
  plan: CacheWrite<T>,
  snapshot: T,
  previous: { dataUpdatedAt: number } | undefined,
  result: ActionResult | null
) => {
  const filter = { exact: true, queryKey: plan.queryKey };
  let next: T | null = null;
  if (result?.type === "success") {
    const data =
      "data" in result
        ? (result.data as Record<string, unknown> | undefined)
        : undefined;
    next = plan.reconcile(snapshot, data);
  }
  if (next === null) {
    client.setQueryData(plan.queryKey, snapshot, {
      updatedAt: previous?.dataUpdatedAt,
    });
    return;
  }
  client.setQueryData(plan.queryKey, next);
  await client.invalidateQueries(filter);
};

/** Map the action result to the small shape that forms read. */
const resultOf = (result: ActionResult | null): WriteOutcome => {
  if (result?.type === "redirect") {
    return { ok: true };
  }
  if (result?.type === "success") {
    return {
      data: result.data as Record<string, unknown> | undefined,
      ok: true,
    };
  }
  if (result?.type === "failure") {
    return {
      failure: result.data as Record<string, unknown> | undefined,
      ok: false,
    };
  }
  return {
    error: "Could not confirm the change. Reopen the page before trying again.",
    ok: false,
  };
};
