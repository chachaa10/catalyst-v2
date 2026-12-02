/**
 * The application record is an interactive read on the detail screen. Load
 * supplies the first value. The query re-reads only this record, keyed to the
 * actor, the role assignment, and the application id.
 */
import type { ApplicationDetail } from "@catalyst-v2/core/applications";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { postFormAction } from "../../action-client.js";
import type { FormActionResult } from "../../action-client.js";

export interface ApplicationScope {
  assignmentId: string;
  role: string;
  userId: string;
}

export interface ApplicationRecord {
  application: ApplicationDetail;
  offerId: string | null;
}

export const applicationOptions = (
  scope: ApplicationScope,
  applicationId: string,
  initialData: ApplicationRecord
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<ApplicationRecord> => {
      const response = await fetch(
        `/student/applications/${applicationId}/record?${params}`,
        { signal }
      );
      if (!response.ok || response.redirected) {
        throw new Error(
          "The application could not refresh. Reopen it to check the state."
        );
      }
      return response.json();
    },
    queryKey: [
      "student",
      "application",
      scope.userId,
      scope.role,
      scope.assignmentId,
      applicationId,
    ],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export type ApplicationAction = "respond" | "withdraw";

interface ApplicationOutcome {
  notice: string;
  unchanged?: boolean;
  response?: "accept" | "decline";
}

type Options = ReturnType<typeof applicationOptions>;
type ApplicationResult =
  | { ok: true; notice: string }
  | { ok: false; message: string };

const optimistic = (
  record: ApplicationRecord,
  action: ApplicationAction,
  response: "accept" | "decline"
): ApplicationRecord => {
  if (action === "withdraw") {
    return {
      ...record,
      application: { ...record.application, status: "withdrawn" },
    };
  }
  return {
    ...record,
    application: {
      ...record.application,
      offerStatus: response === "accept" ? "accepted" : "declined",
      status: response === "accept" ? "accepted" : record.application.status,
    },
  };
};

const send = async (
  element: HTMLFormElement,
  action: ApplicationAction
): Promise<FormActionResult | null> => {
  const sent = await postFormAction(element, `?/${action}`);
  return sent.ok ? sent.value : null;
};

const messageOf = (result: FormActionResult): string => {
  if (result.type === "error" || result.type === "redirect") {
    return "The answer did not reach the server. Try again.";
  }
  const data = result.data as { message?: string } | null;
  return data?.message ?? "The answer did not reach the server. Try again.";
};

/** One write at a time per form, so an older rollback cannot erase a newer answer. */
const locks = new WeakSet<HTMLFormElement>();

export const writeApplication = async (
  client: QueryClient,
  options: Options,
  element: HTMLFormElement,
  action: ApplicationAction,
  response: "accept" | "decline"
): Promise<ApplicationResult> => {
  if (locks.has(element)) {
    return { message: "Wait for the current answer to finish.", ok: false };
  }
  locks.add(element);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<ApplicationRecord>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry && client.getQueryCache().find(filter) === entry;
  const restore = () => {
    if (confirmed && stillCurrent() && previous) {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  };

  if (confirmed && stillCurrent() && previous) {
    const next = optimistic(confirmed, action, response);
    if (next !== confirmed) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await send(element, action);
  locks.delete(element);
  if (!result) {
    restore();
    void client.invalidateQueries(filter);
    return {
      message: "The result is unknown. The page reloads the current state.",
      ok: false,
    };
  }
  if (result.type === "failure" || result.type === "error") {
    restore();
    // The page may hold a stale offer. Read the record again so the state
    // matches the server after a refused answer.
    void client.invalidateQueries(filter);
    return { message: messageOf(result), ok: false };
  }
  if (result.type === "redirect") {
    return { notice: "Application changed.", ok: true };
  }

  const data = (result.data ?? null) as ApplicationOutcome | null;
  if (data?.unchanged) {
    restore();
    return { notice: data.notice, ok: true };
  }
  if (confirmed && stillCurrent() && previous) {
    client.setQueryData(queryKey, optimistic(confirmed, action, response), {
      updatedAt: previous.dataUpdatedAt,
    });
  }
  return { notice: data?.notice ?? "Application changed.", ok: true };
};
