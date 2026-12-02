/**
 * Cache policy for private journal notes.
 *
 * The SvelteKit load owns the first read. A scoped TanStack Query owns later
 * reads. A save or a delete changes the cache at once, then reconciles with the
 * entry that the server returns. A no-op save restores the snapshot and does
 * not refetch. The key holds the actor and assignment, so one student's notes
 * never reach another account.
 */
import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { JournalEntry } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";

import type { OjtRead, StudentScope } from "../war/week-data.js";

export interface JournalFailure {
  error: string;
  errors?: Record<string, string[]>;
  values?: { body: string; entryDate: string; entryId: string };
}

export type JournalOutcome =
  | {
      status: "changed";
      kind: "saved" | "deleted";
      entry: JournalEntry | null;
      id: string;
    }
  | { status: "unchanged"; kind: "saved"; id: string };

export type JournalWrite =
  | { ok: true; outcome: JournalOutcome }
  | { ok: false; failure: JournalFailure };

export const journalOptions = (
  scope: StudentScope,
  initialData: OjtRead<JournalEntry[]>
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });
  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }): Promise<OjtRead<JournalEntry[]>> => {
      const response = await fetch(`/student/journal/data?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the journal. Reopen the page.");
      }
      return response.json();
    },
    queryKey: ["student-journal", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export const sendJournalAction = async (
  action: "save" | "delete",
  values: Record<string, string>,
  scope: StudentScope
): Promise<JournalWrite> => {
  const body = new URLSearchParams({
    ...values,
    assignment: scope.assignmentId,
  });
  const response = await fetch(`?/${action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<
    { outcome: JournalOutcome },
    Record<string, unknown>
  >(await response.text());
  if (result.type === "success" && result.data) {
    return { ok: true, outcome: result.data.outcome };
  }
  if (result.type === "failure" && result.data) {
    return { ok: false, failure: result.data as unknown as JournalFailure };
  }
  if (result.type === "redirect") {
    await applyAction(result);
  }
  return {
    ok: false,
    failure: { error: "Could not save the note. Try again." },
  };
};

const sortNotes = (rows: JournalEntry[]) =>
  rows.toSorted((left, right) => right.entryDate.localeCompare(left.entryDate));

export const optimisticJournal = (
  data: OjtRead<JournalEntry[]>,
  write: { action: "save" | "delete"; values: Record<string, string> }
): OjtRead<JournalEntry[]> => {
  if (!data.ok) {
    return data;
  }
  const { entryId, body, entryDate } = write.values;
  if (write.action === "delete") {
    return { ok: true, value: data.value.filter((row) => row.id !== entryId) };
  }
  const rows = data.value.filter((row) => row.id !== entryId);
  const entry: JournalEntry = {
    body,
    entryDate,
    id: entryId.length > 0 ? entryId : "pending-journal",
    updatedAt: new Date().toISOString(),
  };
  return { ok: true, value: sortNotes([...rows, entry]) };
};

export const reconcileJournal = (
  data: OjtRead<JournalEntry[]>,
  outcome: JournalOutcome
): OjtRead<JournalEntry[]> => {
  if (!data.ok) {
    return data;
  }
  if (outcome.status === "unchanged") {
    return data;
  }
  if (outcome.kind === "deleted") {
    return {
      ok: true,
      value: data.value.filter((row) => row.id !== outcome.id),
    };
  }
  const rows = data.value.filter(
    (row) => row.id !== outcome.id && row.id !== "pending-journal"
  );
  if (!outcome.entry) {
    return { ok: true, value: rows };
  }
  return { ok: true, value: sortNotes([...rows, outcome.entry]) };
};

/**
 * Writes to one student's journal are single-flight. The cached snapshot stays
 * exclusive, so an older rollback cannot erase a newer note.
 */
const activeWrites = new WeakMap<QueryClient, Set<string>>();

export const writeJournal = async (
  client: QueryClient,
  options: ReturnType<typeof journalOptions>,
  scope: StudentScope,
  action: "save" | "delete",
  values: Record<string, string>
): Promise<JournalWrite> => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(scope.userId)) {
    return {
      ok: false,
      failure: { error: "Wait for the current note to finish saving." },
    };
  }
  locks.add(scope.userId);
  const filter = { exact: true, queryKey: options.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<OjtRead<JournalEntry[]>>(
    options.queryKey
  );
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    const next = optimisticJournal(confirmed, { action, values });
    if (next !== confirmed) {
      client.setQueryData(options.queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await settle(() => sendJournalAction(action, values, scope));
  if (confirmed && stillCurrent()) {
    const outcome = result.ok && result.value.ok ? result.value.outcome : null;
    const changed = outcome?.status === "changed";
    client.setQueryData(
      options.queryKey,
      outcome ? reconcileJournal(confirmed, outcome) : confirmed,
      { updatedAt: changed ? undefined : previous.dataUpdatedAt }
    );
    if (changed) {
      void client.invalidateQueries(filter);
    }
  }
  locks.delete(scope.userId);
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: {
          error:
            "Could not confirm the note. Reopen the journal before trying again.",
        },
      };
};
