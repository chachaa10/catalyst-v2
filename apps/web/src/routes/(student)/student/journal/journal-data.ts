import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import type { JournalEntry } from "#lib/ojt/views.js";
import { settle } from "#lib/settle.ts";
import type {
  OjtRead,
  StudentScope,
} from "@/routes/(student)/student/war/week-data.js";

export interface JournalFailure {
  [key: string]:
    | Record<string, string[]>
    | string
    | string[]
    | { body: string; entryDate: string; entryId: string }
    | undefined;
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

interface JsonObject {
  readonly [key: string]: JsonValue;
}

type JsonValue =
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | JsonObject
  | null;

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null;

const hasStringAt = (
  value: JsonObject,
  key: string
): value is JsonObject & Record<string, string> =>
  typeof value[key] === "string";

const hasStrings = <K extends string>(
  value: unknown,
  keys: readonly K[]
): value is Record<K, string> =>
  isRecord(value) && keys.every((key) => hasStringAt(value, key));

const isArrayOf = <T>(
  value: unknown,
  guard: (item: unknown) => item is T
): value is T[] => Array.isArray(value) && value.every(guard);

const isJournalEntry = (value: unknown): value is JournalEntry =>
  hasStrings(value, ["body", "entryDate", "id", "updatedAt"]);

const isOjtRead = (value: unknown): value is OjtRead<JournalEntry[]> => {
  if (!isRecord(value)) {
    return false;
  }

  if (value["ok"] === true) {
    return isArrayOf(value["value"], isJournalEntry);
  }

  if (value["ok"] !== false) {
    return false;
  }

  return (
    isRecord(value["failure"]) &&
    hasStrings(value["failure"], ["code", "message"])
  );
};

const isJournalFailure = (value: unknown): value is JournalFailure => {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value["error"] === "string" &&
    (value["errors"] === undefined || isRecord(value["errors"])) &&
    (value["values"] === undefined ||
      hasStrings(value["values"], ["body", "entryDate", "entryId"]))
  );
};

export const journalOptions = (
  scope: StudentScope,
  initialData: OjtRead<JournalEntry[]>
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/student/journal/data?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the journal. Reopen the page.");
      }

      const data: unknown = await response.json();

      if (!isOjtRead(data)) {
        throw new Error("Could not refresh the journal. Reopen the page.");
      }

      return data;
    },
    queryKey: ["student-journal", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

const sendJournalAction = async (
  action: "save" | "delete",
  values: Record<string, string>,
  scope: StudentScope
) => {
  const body = new URLSearchParams({
    ...values,
    assignment: scope.assignmentId,
  });

  const response = await fetch(`?/${action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });

  const result = deserialize<{ outcome: JournalOutcome }, JournalFailure>(
    await response.text()
  );

  if (result.type === "success" && result.data !== undefined) {
    return { ok: true, outcome: result.data.outcome };
  }

  if (result.type === "failure" && result.data !== undefined) {
    if (!isJournalFailure(result.data)) {
      return {
        ok: false,
        failure: { error: "Could not save the note. Try again." },
      };
    }

    return { ok: false, failure: result.data };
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

const optimisticJournal = (
  data: OjtRead<JournalEntry[]>,
  write: { action: "save" | "delete"; values: Record<string, string> }
) => {
  if ("failure" in data) {
    return data;
  }

  const { entryId = "", body = "", entryDate = "" } = write.values;

  if (write.action === "delete") {
    const read: OjtRead<JournalEntry[]> = {
      ok: true,
      value: data.value.filter((row) => row.id !== entryId),
    };

    return read;
  }

  const rows = data.value.filter((row) => row.id !== entryId);

  const entry: JournalEntry = {
    body,
    entryDate,
    id: entryId.length > 0 ? entryId : "pending-journal",
    updatedAt: new Date().toISOString(),
  };

  const read: OjtRead<JournalEntry[]> = {
    ok: true,
    value: sortNotes([...rows, entry]),
  };

  return read;
};

const reconcileJournal = (
  data: OjtRead<JournalEntry[]>,
  outcome: JournalOutcome
) => {
  if ("failure" in data) {
    return data;
  }

  if (outcome.status === "unchanged") {
    return data;
  }

  if (outcome.kind === "deleted") {
    const read: OjtRead<JournalEntry[]> = {
      ok: true,
      value: data.value.filter((row) => row.id !== outcome.id),
    };

    return read;
  }

  const rows = data.value.filter(
    (row) => row.id !== outcome.id && row.id !== "pending-journal"
  );

  const value =
    outcome.entry === null ? rows : sortNotes([...rows, outcome.entry]);

  const read: OjtRead<JournalEntry[]> = { ok: true, value };

  return read;
};

const activeWrites = new WeakMap<QueryClient, Set<string>>();

interface QueryTimestamp {
  dataUpdatedAt: number;
}

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

type JournalQueryOptions = ReturnType<typeof journalOptions>;

const applyOptimisticWrite = (
  client: QueryClient,
  options: JournalQueryOptions,
  confirmed: OjtRead<JournalEntry[]>,
  previous: QueryTimestamp,
  action: "save" | "delete",
  values: Record<string, string>
) => {
  const next = optimisticJournal(confirmed, { action, values });

  if (next !== confirmed) {
    client.setQueryData(options.queryKey, next, {
      updatedAt: previous.dataUpdatedAt,
    });
  }
};

const applyConfirmedOutcome = (
  client: QueryClient,
  options: JournalQueryOptions,
  confirmed: OjtRead<JournalEntry[]>,
  previous: QueryTimestamp,
  outcome: JournalOutcome | null
) => {
  const changed = outcome?.status === "changed";

  client.setQueryData(
    options.queryKey,
    outcome ? reconcileJournal(confirmed, outcome) : confirmed,
    setDataOptions(changed ? undefined : previous.dataUpdatedAt)
  );

  if (changed) {
    void client.invalidateQueries({ exact: true, queryKey: options.queryKey });
  }
};

export const writeJournal = async (
  client: QueryClient,
  options: ReturnType<typeof journalOptions>,
  scope: StudentScope,
  action: "save" | "delete",
  values: Record<string, string>
) => {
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
    entry !== undefined && client.getQueryCache().find(filter) === entry;

  if (confirmed && stillCurrent()) {
    applyOptimisticWrite(client, options, confirmed, previous, action, values);
  }

  const result = await settle(
    async () => await sendJournalAction(action, values, scope)
  );

  if (confirmed && stillCurrent()) {
    const outcome =
      result.ok &&
      "outcome" in result.value &&
      result.value.outcome !== undefined
        ? result.value.outcome
        : null;

    applyConfirmedOutcome(client, options, confirmed, previous, outcome);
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
