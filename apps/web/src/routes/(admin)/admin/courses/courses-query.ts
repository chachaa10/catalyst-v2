import type { CourseRow } from "@catalyst-v2/core/academics";
import type { QueryClient, QueryKey } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { Schema } from "effect";
import { z } from "zod";

import { postAction } from "@/routes/admin/terms/form-action.js";

export interface CourseScope {
  userId: string;
  role: string;
  assignmentId: string;
}

export interface CourseFailure {
  error?: string;
  errors?: { hours?: string[]; id?: string[] };
  values?: { hours: string; id: string };
}

interface CourseWritePlan {
  readonly optimistic: (rows: CourseRow[]) => CourseRow[];
  readonly queryKey: QueryKey;
  readonly reconcile: (
    rows: CourseRow[],
    data: z.infer<typeof courseHoursDataSchema> | undefined
  ) => CourseRow[] | null;
}

const courseHoursDataSchema = z.object({
  hours: z.number(),
  id: z.string(),
  message: z.string().optional(),
  unchanged: z.boolean().optional(),
});

const courseFailureDataSchema = z.object({
  error: z.string().optional(),
  errors: z
    .object({
      hours: z.array(z.string()).optional(),
      id: z.array(z.string()).optional(),
    })
    .optional(),
  values: z.object({ hours: z.string(), id: z.string() }).optional(),
});

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const isCourseRow = (value: unknown): value is CourseRow =>
  Schema.is(
    Schema.Struct({
      code: Schema.String,
      defaultHours: Schema.Finite,
      id: Schema.String,
      livePlacementCount: Schema.Finite,
      name: Schema.String,
      programCode: Schema.String,
      programName: Schema.String,
    })
  )(value);

const resultOf = (result: Awaited<ReturnType<typeof postAction>>) => {
  if (result?.type === "redirect") {
    return { ok: true };
  }

  if (result?.type === "success") {
    const parsed = courseHoursDataSchema.safeParse(result.data);

    return { data: parsed.success ? parsed.data : undefined, ok: true };
  }

  if (result?.type === "failure") {
    const parsed = courseFailureDataSchema.safeParse(result.data);

    return {
      failure: parsed.success ? parsed.data : undefined,
      ok: false,
    };
  }

  return {
    error: "Could not confirm the change. Reopen the page before trying again.",
    ok: false,
  };
};

const settleCache = async (
  client: QueryClient,
  plan: CourseWritePlan,
  snapshot: CourseRow[],
  previous: { dataUpdatedAt: number } | undefined,
  result: Awaited<ReturnType<typeof postAction>>
) => {
  const filter = { exact: true, queryKey: plan.queryKey };
  let next: CourseRow[] | null = null;

  if (result?.type === "success") {
    const parsed = courseHoursDataSchema.safeParse(result.data);

    next = parsed.success ? plan.reconcile(snapshot, parsed.data) : null;
  }

  if (next === null) {
    client.setQueryData(
      plan.queryKey,
      snapshot,
      setDataOptions(previous?.dataUpdatedAt)
    );

    return;
  }

  client.setQueryData(plan.queryKey, next);
  await client.invalidateQueries(filter);
};

const writeCourseHours = async (
  client: QueryClient,
  lockKey: string,
  action: string,
  values: { hours: string; id: string },
  plan: CourseWritePlan
) => {
  const active = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, active);

  if (active.has(lockKey)) {
    return { error: "Wait for the current change to finish.", ok: false };
  }

  active.add(lockKey);

  const filter = { exact: true, queryKey: plan.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<CourseRow[]>(plan.queryKey);
  const snapshot = previous?.data;

  const stillCurrent = () =>
    entry !== undefined && client.getQueryCache().find(filter) === entry;

  if (snapshot !== undefined && stillCurrent()) {
    const next = plan.optimistic(snapshot);

    if (next !== snapshot) {
      client.setQueryData(
        plan.queryKey,
        next,
        setDataOptions(previous?.dataUpdatedAt)
      );
    }
  }

  const result = await postAction(action, values);

  if (snapshot !== undefined && stillCurrent()) {
    await settleCache(client, plan, snapshot, previous, result);
  }

  active.delete(lockKey);

  return resultOf(result);
};

export const courseListOptions = (
  scope: CourseScope,
  initialData: CourseRow[]
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/courses/courses?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the course list. Reopen Courses.");
      }

      const value: unknown = await response.json();

      if (!Array.isArray(value) || !value.every(isCourseRow)) {
        throw new Error("Could not refresh the course list. Reopen Courses.");
      }

      return value;
    },
    queryKey: ["courses", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export const saveCourseHours = async (
  client: QueryClient,
  options: ReturnType<typeof courseListOptions>,
  values: { hours: string; id: string }
) =>
  await writeCourseHours(client, `course:${values.id}`, "?/saveHours", values, {
    optimistic: (rows) => {
      const hours = Number(values.hours);

      if (!Number.isFinite(hours)) {
        return rows;
      }

      return rows.map((row) =>
        row.id === values.id ? { ...row, defaultHours: hours } : row
      );
    },
    reconcile: (rows, data) => {
      if (data === undefined || data.unchanged === true) {
        return null;
      }

      if (!Number.isFinite(data.hours)) {
        return null;
      }

      return rows.map((row) =>
        row.id === data.id ? { ...row, defaultHours: data.hours } : row
      );
    },
    queryKey: options.queryKey,
  });
