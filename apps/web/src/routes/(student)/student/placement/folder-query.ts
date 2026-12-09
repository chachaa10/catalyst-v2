import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import type {
  ClearanceView,
  FolderDraftRead,
  FolderDraftView,
} from "#lib/ojt/views.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { settle } from "#lib/settle.ts";
import type { ActionData } from "@/routes/(student)/student/action-client.js";
import { postFormAction } from "@/routes/(student)/student/action-client.js";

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

type JsonRecord = Record<string, z.infer<ReturnType<typeof z.json>>>;

const jsonRecordSchema = z.record(z.string(), z.json());

const isRecord = (value: unknown): value is JsonRecord =>
  jsonRecordSchema.safeParse(value).success;

const isOjtResult = (value: unknown): value is OjtResult<unknown> =>
  isRecord(value) && typeof value["ok"] === "boolean";

const isFolderRecord = (value: unknown): value is FolderRecord =>
  isRecord(value) &&
  isOjtResult(value["clearance"]) &&
  isOjtResult(value["draft"]);

const folderDraftSchema = z.object({
  files: z.array(
    z.object({
      documentId: z.string(),
      fileName: z.string(),
      kind: z.enum([
        "company_acceptance",
        "memorandum_of_agreement",
        "statement_of_co_responsibility",
      ]),
      sizeBytes: z.number(),
    })
  ),
  outsideCompanyAddress: z.string(),
  outsideCompanyName: z.string(),
  route: z.nullable(z.enum(["outside", "portal"])),
  savedAt: z.string(),
});

export const folderOptions = (
  scope: FolderScope,
  initialData: FolderRecord
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/student/placement/folder?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "The folder could not refresh. Reopen the initial folder."
        );
      }

      const value: unknown = await response.json();

      if (!isFolderRecord(value)) {
        throw new Error(
          "The folder could not refresh. Reopen the initial folder."
        );
      }

      return value;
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
  data?: FolderRecord | undefined;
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

const optimistic: (
  record: FolderRecord,
  action: FolderAction,
  predicted: FolderPredicted | null
) => FolderRecord = (record, action, predicted) => {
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
              predicted.route === "portal" || predicted.route === "outside"
                ? predicted.route
                : null,
            savedAt: predicted.savedAt,
          },
        },
      },
    };
  }

  return record;
};

const emptyDraft = () => ({
  draft: null,
  heldReason: null,
  open: true,
  restore: false,
});

const applyOutcome: (
  client: QueryClient,
  queryKey: readonly unknown[],
  filter: { exact: boolean; queryKey: readonly unknown[] },
  data: FolderSuccess | null,
  previous: PreviousState | undefined,
  confirmed: FolderRecord | undefined,
  stillCurrent: () => boolean,
  rollback: () => void
) => FolderWriteResult = (
  client,
  queryKey,
  filter,
  data,
  previous,
  confirmed,
  stillCurrent,
  rollback
) => {
  if (data?.unchanged === true) {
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

  if (data?.draftRemoved === true) {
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

const failureMessage = (result: {
  data?: ActionData | null;
  type?: string;
}) => {
  if (result.type === "error" || result.type === "redirect") {
    return "The folder was not changed. Check the connection and try again.";
  }

  const message = z.string().safeParse(result.data?.["message"]);

  return message.success
    ? message.data
    : "The folder was not changed. Check the fields and try again.";
};

const folderSuccessSchema = z.object({
  draftRemoved: z.boolean().optional(),
  draftSaved: folderDraftSchema.optional(),
  notice: z.string().optional(),
  unchanged: z.boolean().optional(),
});

const toFolderSuccess = (value: ActionData | null) => {
  const parsed = folderSuccessSchema.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  const { draftRemoved, draftSaved, notice, unchanged } = parsed.data;
  const result: FolderSuccess = {};

  if (draftRemoved === true) {
    result.draftRemoved = true;
  }

  if (draftSaved !== undefined) {
    result.draftSaved = draftSaved;
  }

  if (notice !== undefined) {
    result.notice = notice;
  }

  if (unchanged === true) {
    result.unchanged = true;
  }

  return result;
};

export const writeFolder: (
  client: QueryClient,
  options: Options,
  scope: FolderScope,
  element: HTMLFormElement,
  action: FolderAction,
  predicted: FolderPredicted | null
) => Promise<FolderWriteResult> = async (
  client,
  options,
  scope,
  element,
  action,
  predicted
) => {
  const active = locks.get(client) ?? new Set<string>();
  locks.set(client, active);

  if (active.has(scope.userId)) {
    return {
      message: "Wait for the current folder change to finish.",
      ok: false,
    };
  }

  active.add(scope.userId);

  const outcome = await settle(
    async () => await commitFolder(client, options, element, action, predicted)
  );

  active.delete(scope.userId);

  return outcome.ok
    ? outcome.value
    : {
        message: "The folder change did not reach the server. Try again.",
        ok: false,
      };
};

const commitFolder: (
  client: QueryClient,
  options: Options,
  element: HTMLFormElement,
  action: FolderAction,
  predicted: FolderPredicted | null
) => Promise<FolderWriteResult> = async (
  client,
  options,
  element,
  action,
  predicted
) => {
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<FolderRecord>(queryKey);
  const confirmed = previous?.data;

  const stillCurrent = () =>
    Boolean(entry && client.getQueryCache().find(filter) === entry);

  const rollback = () => {
    if (confirmed && stillCurrent() && previous !== undefined) {
      client.setQueryData(queryKey, confirmed, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  };

  if (confirmed && stillCurrent() && previous !== undefined) {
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

  const data = toFolderSuccess(result.data ?? null);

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
