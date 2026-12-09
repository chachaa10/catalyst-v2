import { applyAction, deserialize } from "$app/forms";
import type { QueryClient, QueryKey } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";
import type { Settled } from "#lib/settle.ts";

import type { EmployerScope } from "./employer-scope.js";
import { employerKey, scopeFields } from "./employer-scope.js";

export interface EmployerOutcome<T = unknown> {
  data?: T;
  message?: string;
  status: "changed" | "unchanged";
}

export interface EmployerFailure {
  readonly [key: string]:
    | string
    | string[]
    | Record<string, string>
    | Record<string, string[]>
    | Partial<Record<string, string[]>>
    | null
    | undefined;
  duplicateCompanyName?: string | null;
  error: string;
  errors?: Partial<Record<string, string[]>>;
  values?: Record<string, string>;
}

export type EmployerResult =
  | { ok: true; outcome: EmployerOutcome }
  | { ok: false; failure: EmployerFailure }
  | { ok: false; transport: true };

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const isSameJsonType = <T>(value: unknown, sample: T): value is T => {
  if (value === null || sample === null) {
    return value === sample;
  }

  return typeof value === typeof sample;
};

const isEmployerFailure = (value: unknown): value is EmployerFailure => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return typeof new Map(Object.entries(value)).get("error") === "string";
};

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

export const employerOptions = <T extends object>(input: {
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

  const options = queryOptions<T, Error, T, typeof queryKey>({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${url}?${new URLSearchParams(fields)}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh this view. Reopen the screen.");
      }

      const payload: unknown = await response.json();

      if (!isSameJsonType(payload, initialData)) {
        throw new Error("Could not refresh this view. Reopen the screen.");
      }

      return payload;
    },
    queryKey,
    refetchOnMount: () =>
      activeWrites.get(client)?.has(JSON.stringify(queryKey)) !== true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });

  return options;
};

const send = async (action: string, body: URLSearchParams | FormData) => {
  const response = await fetch(`?/${action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });

  const result = deserialize<{ outcome: EmployerOutcome }, EmployerFailure>(
    await response.text()
  );

  if (result.type === "success" && result.data) {
    return {
      ok: true,
      outcome: result.data.outcome,
    } satisfies EmployerResult;
  }

  if (result.type === "failure" && result.data) {
    if (!isEmployerFailure(result.data)) {
      return {
        ok: false,
        failure: { error: "The change did not complete. Try again." },
      } satisfies EmployerResult;
    }

    return { ok: false, failure: result.data } satisfies EmployerResult;
  }

  if (result.type === "redirect") {
    await applyAction(result);
  }

  return {
    ok: false,
    failure: { error: "The change did not complete. Try again." },
  } satisfies EmployerResult;
};

const settleWrites = async <T>(input: {
  alsoInvalidate: readonly QueryKey[];
  client: QueryClient;
  filter: { readonly exact: true; readonly queryKey: QueryKey };
  previous: number;
  queryKey: QueryKey;
  reconcile?: ((snapshot: T, outcome: EmployerOutcome) => T) | undefined;
  result: Settled<EmployerResult>;
  snapshot: T;
}) => {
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
  client.setQueryData(
    queryKey,
    next,
    setDataOptions(changed ? undefined : previous)
  );

  if (changed) {
    await Promise.all([
      client.invalidateQueries(filter),
      ...alsoInvalidate.map(async (key) => {
        await client.invalidateQueries({ queryKey: key });
      }),
    ]);
  }
};

export const employerWrite = async <T>(input: {
  action: string;
  body: URLSearchParams | FormData;
  client: QueryClient;

  alsoInvalidate?: readonly QueryKey[];
  optimistic?: (current: T) => T;
  queryKey: QueryKey;
  reconcile?: (snapshot: T, outcome: EmployerOutcome) => T;
}) => {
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

  const settled = await settle(async () => await send(action, body));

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
