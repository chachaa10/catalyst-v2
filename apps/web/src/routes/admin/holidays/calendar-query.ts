import { applyAction, deserialize } from "$app/forms";
import type { QueryClient } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";

import { settle } from "#lib/settle.ts";

import type {
  HolidayAction,
  HolidayCalendar,
  HolidayFailure,
  HolidayOutcome,
} from "./calendar.js";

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
    queryFn: async ({ signal }): Promise<HolidayCalendar> => {
      const response = await fetch(`/admin/holidays/calendar?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the holiday calendar. Reopen Holidays."
        );
      }
      return response.json();
    },
    queryKey: [
      "holidays",
      scope.userId,
      scope.role,
      scope.assignmentId,
      scope.termId,
    ],
    refetchOnMount: () => !activeWrites.get(client)?.has(scope.termId),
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

const sendAction = async (
  write: HolidayAction,
  assignmentId: string
): Promise<WriteResult> => {
  const body = new URLSearchParams({
    ...write.values,
    assignment: assignmentId,
  });
  const response = await fetch(`?/${write.action}`, {
    body,
    headers: { accept: "application/json", "x-sveltekit-action": "true" },
    method: "POST",
  });
  const result = deserialize<
    { outcome: HolidayOutcome },
    Record<string, unknown>
  >(await response.text());
  if (result.type === "success" && result.data) {
    return { ok: true, outcome: result.data.outcome };
  }
  if (result.type === "failure" && result.data) {
    return { ok: false, failure: result.data as unknown as HolidayFailure };
  }
  if (result.type === "redirect") {
    await applyAction(result);
  }
  return {
    ok: false,
    failure: { error: "Could not save the holiday change. Try again." },
  };
};

const sortDates = (calendar: HolidayCalendar) =>
  calendar.holidays.toSorted((a, b) => a.date.localeCompare(b.date));

const optimistic = (
  calendar: HolidayCalendar,
  write: HolidayAction
): HolidayCalendar => {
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

const reconcile = (
  calendar: HolidayCalendar,
  { holiday }: HolidayOutcome
): HolidayCalendar => {
  const holidays = calendar.holidays.filter((row) => row.date !== holiday.date);
  if (holiday.kind === "added") {
    const { id, date, name } = holiday;
    holidays.push({ id, date, name });
  }
  return { ...calendar, holidays: sortDates({ ...calendar, holidays }) };
};

// Writes to one term are single-flight across mounted copies of the route.
// That makes the snapshot exclusive. An older rollback cannot erase a newer save.
export const writeHolidayCalendar = async (
  client: QueryClient,
  options: CalendarOptions,
  scope: CalendarScope,
  write: HolidayAction
): Promise<WriteResult> => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);
  if (locks.has(scope.termId)) {
    return {
      ok: false,
      failure: { error: "Wait for the current holiday change to finish." },
    };
  }
  locks.add(scope.termId);
  const { queryKey } = options;
  const filter = { exact: true, queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<HolidayCalendar>(queryKey);
  const confirmed = previous?.data;
  const stillCurrent = () =>
    entry && client.getQueryCache().find(filter) === entry;
  if (confirmed && stillCurrent()) {
    const next = optimistic(confirmed, write);
    if (next !== confirmed) {
      client.setQueryData(queryKey, next, {
        updatedAt: previous.dataUpdatedAt,
      });
    }
  }

  const result = await settle(() => sendAction(write, scope.assignmentId));
  if (confirmed && stillCurrent()) {
    const outcome = result.ok && result.value.ok ? result.value.outcome : null;
    const changed = outcome?.status === "changed";
    client.setQueryData(
      queryKey,
      outcome ? reconcile(confirmed, outcome) : confirmed,
      {
        updatedAt: changed ? undefined : previous.dataUpdatedAt,
      }
    );
    if (changed) {
      await client.invalidateQueries(filter);
    }
  }
  locks.delete(scope.termId);
  return result.ok
    ? result.value
    : {
        ok: false,
        failure: {
          error:
            "Could not confirm the holiday change. Reopen Holidays before trying again.",
        },
      };
};
