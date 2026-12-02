import { applyAction, deserialize } from "$app/forms";
import type {
  DefinedInitialDataOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";
import type { Settled } from "#lib/settle.ts";

import type { EmployerScope } from "./employer-scope.js";
import { employerKey, scopeFields } from "./employer-scope.js";

/** The successful result of one employer write. */
export interface EmployerOutcome<T = unknown> {
  data?: T;
  message?: string;
  status: "changed" | "unchanged";
}

/** A validation or business failure returned by a SvelteKit action. */
export interface EmployerFailure {
  duplicateCompanyName?: string | null;
  error: string;
  errors?: Partial<Record<string, string[]>>;
  values?: Record<string, string>;
}

export type EmployerResult =
  | { ok: true; outcome: EmployerOutcome }
  | { ok: false; failure: EmployerFailure }
  /** The reply never arrived, so the stored state is unknown. */
  | { ok: false; transport: true };

/** Serialize one write per query key across mounted copies of a screen. */
const activeWrites = new WeakMap<QueryClient, Set<string>>();

/** The fields every action body carries with its form values. */
export const employerBody = (
  scope: EmployerScope,
  values: Record<string, string>
) => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries({
    ...scopeFields(scope),
    ...values,
  })) {
    body.set(key, value);
  }
  return body;
};

/**
 * One interactive read. `load` supplies the first value. A fresh entry is not
 * fetched again on mount, on focus, or on reconnect. Only an expiry or a
 * specific invalidation asks for a new copy.
 */
export const employerOptions = <T>(input: {
  client: QueryClient;
  initialData: T;
  params?: Record<string, string>;
  parts: readonly (string | number)[];
  scope: EmployerScope;
  url: string;
}) => {
  const { client, initialData, params = {}, parts, scope, url } = input;
  const queryKey = employerKey(scope, ...parts);
  const fields = { ...scopeFields(scope), ...params };
  return {
    ...queryOptions<T, Error, T, typeof queryKey>({
      gcTime: 5 * 60_000,
      queryFn: async ({ signal }): Promise<T> => {
        const response = await fetch(`${url}?${new URLSearchParams(fields)}`, {
          signal,
        });
        if (!response.ok || response.redirected) {
          throw new Error("Could not refresh this view. Reopen the screen.");
        }
        return response.json() as Promise<T>;
      },
      queryKey,
      refetchOnMount: () =>
        !activeWrites.get(client)?.has(JSON.stringify(queryKey)),
      refetchOnReconnect: false,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: 60_000,
    }),
    initialData,
  } as DefinedInitialDataOptions<T, Error, T, typeof queryKey>;
};

const send = async (
  action: string,
  body: URLSearchParams | FormData
): Promise<EmployerResult> => {
  const response = await fetch(`?/${action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<
    { outcome: EmployerOutcome },
    Record<string, unknown>
  >(await response.text());
  if (result.type === "success" && result.data) {
    return { ok: true, outcome: result.data.outcome };
  }
  if (result.type === "failure" && result.data) {
    return { ok: false, failure: result.data as unknown as EmployerFailure };
  }
  if (result.type === "redirect") {
    await applyAction(result);
  }
  return {
    ok: false,
    failure: { error: "The change did not complete. Try again." },
  };
};

const settleWrites = async <T>(input: {
  alsoInvalidate: readonly QueryKey[];
  client: QueryClient;
  filter: { readonly exact: true; readonly queryKey: QueryKey };
  previous: number;
  queryKey: QueryKey;
  reconcile?: (snapshot: T, outcome: EmployerOutcome) => T;
  result: Settled<EmployerResult>;
  snapshot: T;
}): Promise<void> => {
  const {
    alsoInvalidate,
    client,
    filter,
    previous,
    queryKey,
    reconcile,
    result,
    snapshot,
  } = input;
  if (!result.ok || !result.value.ok) {
    client.setQueryData(queryKey, snapshot, { updatedAt: previous });
    return;
  }
  const { outcome } = result.value;
  const changed = outcome.status === "changed";
  const next = changed && reconcile ? reconcile(snapshot, outcome) : snapshot;
  client.setQueryData(queryKey, next, {
    updatedAt: changed ? undefined : previous,
  });
  if (changed) {
    await Promise.all([
      client.invalidateQueries(filter),
      ...alsoInvalidate.map((key) =>
        client.invalidateQueries({ queryKey: key })
      ),
    ]);
  }
};

/**
 * Write through a SvelteKit action and keep the relevant query honest.
 *
 * The optimistic change lands before the reply. A real change reconciles with
 * the returned row and invalidates only this key. A no-op restores the saved
 * copy with its original freshness and sends no refresh. A failed write rolls
 * the copy back to the snapshot. A newer successful write cannot be erased by
 * an older rollback, because writes to one key are single-flight.
 */
export const employerWrite = async <T>(input: {
  action: string;
  body: URLSearchParams | FormData;
  client: QueryClient;
  /** Related list keys that a successful change must refresh as well. */
  alsoInvalidate?: readonly QueryKey[];
  optimistic?: (current: T) => T;
  queryKey: QueryKey;
  reconcile?: (snapshot: T, outcome: EmployerOutcome) => T;
}): Promise<EmployerResult> => {
  const {
    action,
    body,
    client,
    alsoInvalidate = [],
    optimistic,
    queryKey,
    reconcile,
  } = input;
  const lock = JSON.stringify(queryKey);
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(lock)) {
    return {
      ok: false,
      failure: { error: "Wait for the current change to finish." },
    };
  }
  locks.add(lock);

  const filter = { exact: true, queryKey } as const;
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<T>(queryKey);
  const snapshot = previous?.data;
  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;
  if (snapshot !== undefined && previous !== undefined && stillCurrent()) {
    const next = optimistic?.(snapshot);
    if (next !== undefined && next !== snapshot) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const settled = await settle(() => send(action, body));
  if (snapshot !== undefined && previous !== undefined && stillCurrent()) {
    await settleWrites({
      alsoInvalidate,
      client,
      filter,
      previous: previous.dataUpdatedAt,
      queryKey,
      reconcile,
      result: settled,
      snapshot,
    });
  }
  locks.delete(lock);
  return settled.ok ? settled.value : { ok: false, transport: true };
};
