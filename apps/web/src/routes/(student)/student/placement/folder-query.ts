/**
 * The initial folder is an interactive record. Load supplies the first value.
 * A save, removal, or send updates that one keyed view before the answer
 * arrives, then reconciles with the server result.
 */
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type {
  ClearanceView,
  FolderDraftRead,
  FolderDraftView,
} from "#lib/ojt/views.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { settle } from "#lib/settle.ts";

import { postFormAction } from "../action-client.js";
import type { FormActionResult } from "../action-client.js";

export interface FolderScope {
  assignmentId: string;
  role: string;
  userId: string;
}

export interface FolderRecord {
  clearance: OjtResult<ClearanceView | null>;
  draft: OjtResult<FolderDraftRead>;
}

export interface FolderPredicted {
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: string;
  savedAt: string;
}

export const folderOptions = (
  scope: FolderScope,
  initialData: FolderRecord
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<FolderRecord> => {
      const response = await fetch(`/student/placement/folder?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "The folder could not refresh. Reopen the initial folder."
        );
      }
      return response.json();
    },
    queryKey: [
      "student",
      "folder",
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

type Options = ReturnType<typeof folderOptions>;
type FolderAction = "submit" | "saveDraft" | "removeDraft";
interface PreviousState {
  data?: FolderRecord;
  dataUpdatedAt: number;
}

interface FolderSuccess {
  draftRemoved?: boolean;
  draftSaved?: FolderDraftView;
  notice?: string;
  unchanged?: boolean;
}

export type FolderWriteResult =
  | {
      ok: true;
      notice: string;
      draft?: FolderDraftView | null;
      unchanged?: boolean;
    }
  | { ok: false; message: string };

const locks = new WeakMap<QueryClient, Set<string>>();

const optimistic = (
  record: FolderRecord,
  action: FolderAction,
  predicted: FolderPredicted | null
): FolderRecord => {
  if (action === "removeDraft") {
    return {
      ...record,
      draft: {
        ok: true,
        value: { draft: null, heldReason: null, open: true, restore: false },
      },
    };
  }
  if (action === "saveDraft" && record.draft.ok && predicted) {
    return {
      ...record,
      draft: {
        ok: true,
        value: {
          ...record.draft.value,
          draft: {
            files: record.draft.value.draft?.files ?? [],
            outsideCompanyAddress: predicted.outsideCompanyAddress,
            outsideCompanyName: predicted.outsideCompanyName,
            route:
              predicted.route === ""
                ? null
                : (predicted.route as "portal" | "outside"),
            savedAt: predicted.savedAt,
          },
        },
      },
    };
  }
  // A send does not fabricate a ClearanceView. Keep the authoritative state
  // until the action confirms and the query refreshes with its receipt.
  return record;
};

const emptyDraft = (): FolderDraftRead => ({
  draft: null,
  heldReason: null,
  open: true,
  restore: false,
});

const applyOutcome = (
  client: QueryClient,
  queryKey: readonly unknown[],
  filter: { exact: boolean; queryKey: readonly unknown[] },
  data: FolderSuccess | null,
  previous: PreviousState | undefined,
  confirmed: FolderRecord | undefined,
  stillCurrent: () => boolean,
  rollback: () => void
): FolderWriteResult => {
  if (data?.unchanged) {
    // A repeat send keeps the confirmed record and skips the refetch.
    rollback();
    return {
      notice: data.notice ?? "The folder is already with the adviser.",
      ok: true,
      unchanged: true,
    };
  }
  if (!confirmed || !stillCurrent() || !previous) {
    return { notice: data?.notice ?? "The folder was sent.", ok: true };
  }
  const updatedAt = previous.dataUpdatedAt;
  if (data?.draftSaved) {
    client.setQueryData<FolderRecord>(
      queryKey,
      {
        ...confirmed,
        draft: {
          ok: true,
          value: {
            ...(confirmed.draft.ok ? confirmed.draft.value : emptyDraft()),
            draft: data.draftSaved,
            restore: false,
          },
        },
      },
      { updatedAt }
    );
    return {
      draft: data.draftSaved,
      notice: data.notice ?? "Draft saved.",
      ok: true,
    };
  }
  if (data?.draftRemoved) {
    client.setQueryData<FolderRecord>(
      queryKey,
      { ...confirmed, draft: { ok: true, value: emptyDraft() } },
      { updatedAt }
    );
    return {
      draft: null,
      notice: data.notice ?? "The saved draft was removed.",
      ok: true,
    };
  }
  void client.invalidateQueries(filter);
  return { notice: data?.notice ?? "The folder was sent.", ok: true };
};

const failureMessage = (result: FormActionResult): string => {
  if (result.type === "error" || result.type === "redirect") {
    return "The folder was not changed. Check the connection and try again.";
  }
  const data = result.data as { message?: string } | null;
  return (
    data?.message ??
    "The folder was not changed. Check the fields and try again."
  );
};

/**
 * Writes to one student's folder are single-flight. The snapshot stays
 * exclusive, so an older rollback cannot erase a newer save.
 */
export const writeFolder = async (
  client: QueryClient,
  options: Options,
  scope: FolderScope,
  element: HTMLFormElement,
  action: FolderAction,
  predicted: FolderPredicted | null
): Promise<FolderWriteResult> => {
  const active = locks.get(client) ?? new Set<string>();
  locks.set(client, active);
  if (active.has(scope.userId)) {
    return {
      message: "Wait for the current folder change to finish.",
      ok: false,
    };
  }
  active.add(scope.userId);
  const outcome = await settle(() =>
    commitFolder(client, options, element, action, predicted)
  );
  active.delete(scope.userId);
  return outcome.ok
    ? outcome.value
    : {
        message: "The folder change did not reach the server. Try again.",
        ok: false,
      };
};

const commitFolder = async (
  client: QueryClient,
  options: Options,
  element: HTMLFormElement,
  action: FolderAction,
  predicted: FolderPredicted | null
): Promise<FolderWriteResult> => {
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<FolderRecord>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    Boolean(entry && client.getQueryCache().find(filter) === entry);
  const rollback = () => {
    if (confirmed && stillCurrent() && previous) {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  };

  if (confirmed && stillCurrent() && previous) {
    const next = optimistic(confirmed, action, predicted);
    if (next !== confirmed) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const sent = await postFormAction(element, `?/${action}`);
  if (!sent.ok) {
    rollback();
    return {
      message: "The folder change did not reach the server. Try again.",
      ok: false,
    };
  }
  const result = sent.value;
  if (result.type === "failure" || result.type === "error") {
    rollback();
    return { message: failureMessage(result), ok: false };
  }
  if (result.type === "redirect") {
    return { notice: "The folder changed.", ok: true };
  }
  const data = (result.data ?? null) as FolderSuccess | null;
  return applyOutcome(
    client,
    queryKey,
    filter,
    data,
    previous,
    confirmed,
    stillCurrent,
    rollback
  );
};
