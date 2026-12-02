/** Cache policy for the student's own data requests. */
import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

import type { StudentScope } from "../war/week-data.js";

export interface OwnRequest {
  actionTaken: string | null;
  createdAt: string;
  details: string;
  id: string;
  status: string;
  type: string;
}

export interface RequestFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: { details: string; type: string };
}

export type RequestOutcome =
  | { status: "changed"; request: OwnRequest }
  | { status: "unchanged" };

export type RequestWrite =
  | { ok: true; outcome: RequestOutcome }
  | { ok: false; failure: RequestFailure };

export const requestQueryKey = (scope: StudentScope) =>
  [
    "student-data-requests",
    scope.userId,
    scope.role,
    scope.assignmentId,
  ] as const;

export const requestOptions = (
  scope: StudentScope,
  initialData: OwnRequest[]
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<OwnRequest[]> => {
      const response = await fetch(`/student/data-requests/data?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the requests. Reopen the page.");
      }
      return response.json();
    },
    queryKey: requestQueryKey(scope),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export const sendRequest = async (
  values: { details: string; type: string },
  scope: StudentScope
): Promise<RequestWrite> => {
  const body = new URLSearchParams({
    ...values,
    assignment: scope.assignmentId,
  });
  const result = await settle(async () => {
    const response = await fetch("?/submit", {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<{ outcome: RequestOutcome }, Record<string, unknown>>(
      await response.text()
    );
  });
  if (!result.ok) {
    return {
      ok: false,
      failure: { error: "Could not send the request. Try again." },
    };
  }
  if (result.value.type === "success" && result.value.data) {
    return { ok: true, outcome: result.value.data.outcome };
  }
  if (result.value.type === "failure" && result.value.data) {
    return {
      ok: false,
      failure: result.value.data as unknown as RequestFailure,
    };
  }
  if (result.value.type === "redirect") {
    await applyAction(result.value);
  }
  return {
    ok: false,
    failure: { error: "Could not send the request. Try again." },
  };
};

/** Optimistic row before the server answers. The snapshot restores on failure. */
export const optimisticRequest = (
  rows: OwnRequest[],
  values: { details: string; type: string }
): OwnRequest[] => [
  {
    actionTaken: null,
    createdAt: new Date().toISOString(),
    details: values.details,
    id: "pending-request",
    status: "pending",
    type: values.type,
  },
  ...rows,
];

export const writeRequest = async (
  client: QueryClient,
  options: ReturnType<typeof requestOptions>,
  values: { details: string; type: string }
): Promise<RequestWrite> => {
  const filter = { exact: true, queryKey: options.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<OwnRequest[]>(options.queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    client.setQueryData(
      options.queryKey,
      optimisticRequest(confirmed, values),
      {
        updatedAt: previous.dataUpdatedAt,
      }
    );
  }

  const result = await settle(() =>
    sendRequest(values, {
      assignmentId: options.queryKey[3],
      role: options.queryKey[2],
      userId: options.queryKey[1],
    })
  );
  if (confirmed && stillCurrent()) {
    if (!result.ok || !result.value.ok) {
      client.setQueryData(options.queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    } else {
      void client.invalidateQueries(filter);
    }
  }
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: { error: "Could not confirm the request. Try again." },
      };
};
