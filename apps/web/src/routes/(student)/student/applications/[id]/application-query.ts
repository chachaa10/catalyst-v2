import type { ApplicationDetail } from "@catalyst-v2/core/applications";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { postFormAction } from "@/routes/(student)/student/action-client.js";
import type { FormActionResult } from "@/routes/(student)/student/action-client.js";

const applicationRecordSchema = z.looseObject({
  application: z.looseObject({
    applicationId: z.string(),
    status: z.string(),
  }),
  offerId: z.string().nullable(),
});

const isApplicationRecord = (value: unknown): value is ApplicationRecord =>
  applicationRecordSchema.safeParse(value).success;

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
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/student/applications/${applicationId}/record?${params}`,
        { signal }
      );

      if (!response.ok || response.redirected) {
        throw new Error(
          "The application could not refresh. Reopen it to check the state."
        );
      }

      const payload: unknown = await response.json();

      if (!isApplicationRecord(payload)) {
        throw new Error(
          "The application could not refresh. Reopen it to check the state."
        );
      }

      return payload;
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

const outcomeSchema = z.object({
  notice: z.string(),
  unchanged: z.boolean().optional(),
  response: z.enum(["accept", "decline"]).optional(),
});

type Options = ReturnType<typeof applicationOptions>;

const optimistic = (
  record: ApplicationRecord,
  action: ApplicationAction,
  response: "accept" | "decline"
) => {
  if (action === "withdraw") {
    return {
      ...record,
      application: { ...record.application, status: "withdrawn" },
    } satisfies ApplicationRecord;
  }

  return {
    ...record,
    application: {
      ...record.application,
      offerStatus: response === "accept" ? "accepted" : "declined",
      status: response === "accept" ? "accepted" : record.application.status,
    },
  } satisfies ApplicationRecord;
};

const send = async (element: HTMLFormElement, action: ApplicationAction) => {
  const sent = await postFormAction(element, `?/${action}`);

  return sent.ok ? sent.value : null;
};

const messageSchema = z.object({ message: z.string() });

const messageOf = (result: FormActionResult) => {
  if (result.type === "error" || result.type === "redirect") {
    return "The answer did not reach the server. Try again.";
  }

  const parsed = messageSchema.safeParse(result.data);

  return parsed.success
    ? parsed.data.message
    : "The answer did not reach the server. Try again.";
};

const locks = new WeakSet<HTMLFormElement>();

export const writeApplication = async (
  client: QueryClient,
  options: Options,
  element: HTMLFormElement,
  action: ApplicationAction,
  response: "accept" | "decline"
) => {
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
    entry !== undefined && client.getQueryCache().find(filter) === entry;

  const restore = () => {
    if (confirmed !== undefined && previous !== undefined && stillCurrent()) {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  };

  if (confirmed !== undefined && previous !== undefined && stillCurrent()) {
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

    void client.invalidateQueries(filter);

    return { message: messageOf(result), ok: false };
  }

  if (result.type === "redirect") {
    return { notice: "Application changed.", ok: true };
  }

  const parsedOutcome = outcomeSchema.safeParse(result.data ?? null);
  const outcome = parsedOutcome.success ? parsedOutcome.data : null;

  if (outcome?.unchanged === true) {
    restore();

    return { notice: outcome.notice, ok: true };
  }

  if (confirmed !== undefined && previous !== undefined && stillCurrent()) {
    client.setQueryData(queryKey, optimistic(confirmed, action, response), {
      updatedAt: previous.dataUpdatedAt,
    });
  }

  return { notice: outcome?.notice ?? "Application changed.", ok: true };
};
