import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import type { Settled } from "#lib/settle.ts";
import { settle } from "#lib/settle.ts";

import type {
  HolidayAction,
  HolidayCalendar,
  HolidayFailure,
  HolidayOutcome,
} from "./calendar.js";

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const isHolidayCalendar = (value: unknown): value is HolidayCalendar =>
  typeof value === "object" &&
  value !== null &&
  "holidays" in value &&
  Array.isArray(value.holidays) &&
  "schoolDays" in value &&
  typeof value.schoolDays === "number";

const isHolidayFailure = (value: unknown): value is HolidayFailure =>
  typeof value === "object" &&
  value !== null &&
  "error" in value &&
  typeof value.error === "string";

const holidayFailureDataSchema = z.object({
  error: z.string(),
  values: z
    .object({ date: z.string(), name: z.string(), termId: z.string() })
    .optional(),
  errors: z
    .object({
      date: z.array(z.string()).optional(),
      name: z.array(z.string()).optional(),
      termId: z.array(z.string()).optional(),
    })
    .optional(),
});

type HolidayFailureData = z.infer<typeof holidayFailureDataSchema>;

interface CalendarScope {
  userId: string;
  role: string;
  assignmentId: string;
  termId: string;
}

const activeWrites = new WeakMap<QueryClient, Set<string>>();

export const holidayCalendarOptions = (
  client: QueryClient,
  scope: CalendarScope,
  initialData: HolidayCalendar
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    term: scope.termId,
  });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/holidays/calendar?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the holiday calendar. Reopen Holidays."
        );
      }

      const data: unknown = await response.json();

      if (!isHolidayCalendar(data)) {
        throw new Error(
          "Could not refresh the holiday calendar. Reopen Holidays."
        );
      }

      return data;
    },
    queryKey: [
      "holidays",
      scope.userId,
      scope.role,
      scope.assignmentId,
      scope.termId,
    ],
    refetchOnMount: () => activeWrites.get(client)?.has(scope.termId) !== true,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

type CalendarOptions = ReturnType<typeof holidayCalendarOptions>;

type WriteResult =
  | { ok: true; outcome: HolidayOutcome }
  | { ok: false; failure: HolidayFailure };

const sendAction = async (write: HolidayAction, assignmentId: string) => {
  const body = new URLSearchParams({
    ...write.values,
    assignment: assignmentId,
  });

  const response = await fetch(`?/${write.action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });

  const result = deserialize<{ outcome: HolidayOutcome }, HolidayFailureData>(
    await response.text()
  );

  if (result.type === "success" && result.data) {
    return { ok: true, outcome: result.data.outcome } satisfies WriteResult;
  }

  if (result.type === "failure" && result.data) {
    if (isHolidayFailure(result.data)) {
      return { ok: false, failure: result.data } satisfies WriteResult;
    }

    return {
      ok: false,
      failure: { error: "Could not save the holiday change. Try again." },
    } satisfies WriteResult;
  }

  if (result.type === "redirect") {
    await applyAction(result);
  }

  return {
    ok: false,
    failure: { error: "Could not save the holiday change. Try again." },
  } satisfies WriteResult;
};

const sortDates = (calendar: HolidayCalendar) =>
  calendar.holidays.toSorted((a, b) => a.date.localeCompare(b.date));

const optimistic = (calendar: HolidayCalendar, write: HolidayAction) => {
  const { values } = write;

  if ("id" in values) {
    return {
      ...calendar,
      holidays: calendar.holidays.filter((row) => row.id !== values.id),
    };
  }

  if (calendar.holidays.some((row) => row.date === values.date)) {
    return calendar;
  }

  const predicted = {
    id: "pending-holiday",
    date: values.date,
    name: values.name.trim(),
  };

  return {
    ...calendar,
    holidays: sortDates({
      ...calendar,
      holidays: [...calendar.holidays, predicted],
    }),
  };
};

const reconcile = (calendar: HolidayCalendar, { holiday }: HolidayOutcome) => {
  const holidays = calendar.holidays.filter((row) => row.date !== holiday.date);

  if (holiday.kind === "added") {
    const { id, date, name } = holiday;
    holidays.push({ id, date, name });
  }

  return { ...calendar, holidays: sortDates({ ...calendar, holidays }) };
};

const claimWrite = (client: QueryClient, key: string) => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);

  if (locks.has(key)) {
    return false;
  }

  locks.add(key);

  return true;
};

const captureView = async (
  client: QueryClient,
  queryKey: CalendarOptions["queryKey"]
) => {
  const filter = { exact: true, queryKey } as const;
  const entry = client.getQueryCache().find(filter);

  await client.cancelQueries(filter);
  const previous = client.getQueryState<HolidayCalendar>(queryKey);

  return {
    confirmed: previous?.data,
    filter,
    isCurrent: () =>
      entry !== undefined && client.getQueryCache().find(filter) === entry,
    previous,
  };
};

type CalendarView = Awaited<ReturnType<typeof captureView>>;

const applyPending = (
  client: QueryClient,
  queryKey: CalendarOptions["queryKey"],
  view: CalendarView,
  write: HolidayAction
) => {
  if (!view.confirmed || !view.previous || !view.isCurrent()) {
    return;
  }

  const next = optimistic(view.confirmed, write);

  if (next !== view.confirmed) {
    client.setQueryData(queryKey, next, {
      updatedAt: view.previous.dataUpdatedAt,
    });
  }
};

const applyResult = async (
  client: QueryClient,
  queryKey: CalendarOptions["queryKey"],
  view: CalendarView,
  result: Settled<WriteResult>
) => {
  if (!view.confirmed || !view.previous || !view.isCurrent()) {
    return;
  }

  const outcome = result.ok && result.value.ok ? result.value.outcome : null;
  const changed = outcome?.status === "changed";

  client.setQueryData(
    queryKey,
    outcome ? reconcile(view.confirmed, outcome) : view.confirmed,
    setDataOptions(changed ? undefined : view.previous.dataUpdatedAt)
  );

  if (changed) {
    await client.invalidateQueries(view.filter);
  }
};

export const writeHolidayCalendar = async (
  client: QueryClient,
  options: CalendarOptions,
  scope: CalendarScope,
  write: HolidayAction
) => {
  if (!claimWrite(client, scope.termId)) {
    return {
      ok: false,
      failure: { error: "Wait for the current holiday change to finish." },
    } satisfies WriteResult;
  }

  const { queryKey } = options;
  const view = await captureView(client, queryKey);

  applyPending(client, queryKey, view, write);

  const result = await settle(
    async () => await sendAction(write, scope.assignmentId)
  );

  await applyResult(client, queryKey, view, result);

  activeWrites.get(client)?.delete(scope.termId);

  return result.ok
    ? result.value
    : ({
        ok: false,
        failure: {
          error:
            "Could not confirm the holiday change. Reopen Holidays before trying again.",
        },
      } satisfies WriteResult);
};
