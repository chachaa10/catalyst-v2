import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { postFormAction } from "./action-client.js";
import type { FormActionResult } from "./action-client.js";
import type { NoticeBoard } from "./home.server.js";

export interface StudentScope {
  assignmentId: string;
  role: string;
  userId: string;
}

const isNoticeBoard = (value: unknown): value is NoticeBoard =>
  typeof value === "object" &&
  value !== null &&
  "counts" in value &&
  typeof value.counts === "object" &&
  value.counts !== null &&
  "unread" in value.counts &&
  typeof value.counts.unread === "number" &&
  "failed" in value.counts &&
  typeof value.counts.failed === "number" &&
  "notices" in value &&
  Array.isArray(value.notices);

export const noticeBoardOptions = (
  scope: StudentScope,
  initialData: NoticeBoard
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/student/notices?${params}`, { signal });

      if (!response.ok || response.redirected) {
        throw new Error(
          "The notice board could not refresh. Reopen Student Home."
        );
      }

      const data: unknown = await response.json();

      if (!isNoticeBoard(data)) {
        throw new Error("The notice board returned an unexpected shape.");
      }

      return data;
    },
    queryKey: [
      "student",
      "notices",
      scope.userId,
      scope.role,
      scope.assignmentId,
    ],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

type Options = ReturnType<typeof noticeBoardOptions>;

const marked = (board: NoticeBoard) => {
  const now = new Date().toISOString();

  return {
    counts: { ...board.counts, unread: 0 },
    notices: board.notices.map((notice) => ({
      ...notice,
      readAt: notice.readAt ?? now,
    })),
  };
};

const failureDataSchema = z.object({ message: z.string() });

const successDataSchema = z.object({
  notice: z.string(),
  unchanged: z.boolean().optional(),
});

const actionValueSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.null(),
  z.undefined(),
]);

const formActionResultSchema = z.discriminatedUnion("type", [
  z.object({
    data: z.record(z.string(), actionValueSchema).nullable(),
    status: z.number(),
    type: z.literal("success"),
  }),
  z.object({
    data: z.record(z.string(), actionValueSchema).nullable(),
    status: z.number(),
    type: z.literal("failure"),
  }),
  z.object({
    location: z.string(),
    status: z.number(),
    type: z.literal("redirect"),
  }),
  z.object({
    error: z.instanceof(Error),
    status: z.number(),
    type: z.literal("error"),
  }),
]);

const outcomeOf = (result: FormActionResult) => {
  if (result.type === "failure") {
    const parsed = failureDataSchema.safeParse(result.data ?? {});

    return {
      message: parsed.success
        ? parsed.data.message
        : "The notices were not marked as read.",
      ok: false,
    };
  }

  if (result.type === "error" || result.type === "redirect") {
    return {
      message: "The notices were not marked as read. Try again.",
      ok: false,
    };
  }

  const parsed = successDataSchema.safeParse(result.data ?? {});

  return {
    notice: parsed.success
      ? parsed.data.notice
      : "The notices are marked as read.",
    ok: true,
    unchanged: parsed.success ? parsed.data.unchanged : undefined,
  };
};

export const writeNoticeBoard = async (
  client: QueryClient,
  options: Options,
  scope: StudentScope,
  element: HTMLFormElement,
  action: string
) => {
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<NoticeBoard>(queryKey);
  const confirmed = previous?.data;

  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;

  const restore = () => {
    if (confirmed !== undefined && stillCurrent() && previous !== undefined) {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  };

  if (confirmed !== undefined && stillCurrent() && previous !== undefined) {
    client.setQueryData(queryKey, marked(confirmed), {
      updatedAt: previous.dataUpdatedAt,
    });
  }

  const sent = await postFormAction(element, action);

  if (!sent.ok) {
    restore();

    return {
      message: "The notices were not marked as read. Try again.",
      ok: false,
    };
  }

  const parsed = formActionResultSchema.safeParse(sent.value);

  const result: FormActionResult = parsed.success
    ? parsed.data
    : {
        error: new Error("The notices were not marked as read. Try again."),
        status: 500,
        type: "error",
      };

  if (result.type === "redirect") {
    return { notice: "The notices are marked as read.", ok: true };
  }

  const outcome = outcomeOf(result);

  if (!outcome.ok || outcome.unchanged === true) {
    restore();
  }

  if ("notice" in outcome) {
    return { notice: outcome.notice, ok: true };
  }

  return { message: outcome.message, ok: false };
};
