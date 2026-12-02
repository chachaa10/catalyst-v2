/**
 * The notice board is the one interactive read on Student Home. The page load
 * supplies its first value. The query only refreshes that same board, keyed to
 * the actor and the active role assignment.
 */
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { postFormAction } from "./action-client.js";
import type { FormActionResult } from "./action-client.js";
import type { NoticeBoard } from "./home.server.js";

export interface StudentScope {
  assignmentId: string;
  role: string;
  userId: string;
}

export const noticeBoardOptions = (
  scope: StudentScope,
  initialData: NoticeBoard
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<NoticeBoard> => {
      const response = await fetch(`/student/notices?${params}`, { signal });
      if (!response.ok || response.redirected) {
        throw new Error(
          "The notice board could not refresh. Reopen Student Home."
        );
      }
      return response.json();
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
type NoticeResult =
  | { ok: true; notice: string }
  | { ok: false; message: string };
type NoticeOutcome = NoticeResult & { unchanged?: boolean };

const marked = (board: NoticeBoard): NoticeBoard => {
  const now = new Date().toISOString();
  return {
    counts: { ...board.counts, unread: 0 },
    notices: board.notices.map((notice) => ({
      ...notice,
      readAt: notice.readAt ?? now,
    })),
  };
};

const outcomeOf = (result: FormActionResult): NoticeOutcome => {
  if (result.type === "failure") {
    const data = result.data as { message?: string } | null;
    return {
      message: data?.message ?? "The notices were not marked as read.",
      ok: false,
    };
  }
  if (result.type === "error" || result.type === "redirect") {
    return {
      message: "The notices were not marked as read. Try again.",
      ok: false,
    };
  }
  const data = result.data as { notice?: string; unchanged?: boolean } | null;
  return {
    notice: data?.notice ?? "The notices are marked as read.",
    ok: true,
    unchanged: data?.unchanged,
  };
};

/**
 * Mark every notice read. The board changes before the answer arrives, and
 * the snapshot goes back if the write fails or if nothing was unread.
 */
export const writeNoticeBoard = async (
  client: QueryClient,
  options: Options,
  scope: StudentScope,
  element: HTMLFormElement,
  action: string
): Promise<NoticeResult> => {
  // The action rechecks the actor and role, so a stale tab cannot mark another
  // account's notices read. The scope stays in the key for cache isolation.
  void scope;
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<NoticeBoard>(queryKey);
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
  const result = sent.value;
  if (result.type === "redirect") {
    return { notice: "The notices are marked as read.", ok: true };
  }
  const outcome = outcomeOf(result);
  if (!outcome.ok || outcome.unchanged) {
    restore();
  }
  if ("notice" in outcome) {
    return { notice: outcome.notice, ok: true };
  }
  return { message: outcome.message, ok: false };
};
