import { applyAction, deserialize } from "$app/forms";
import type { ActionResult } from "$app/forms";
import type { QueryClient, QueryKey } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { settle } from "#lib/settle.ts";

export interface SectionCourseScope {
  userId: string;
  role: string;
  assignmentId: string;
  search: string;
}

export interface BulkOutcome {
  status: "changed" | "unchanged";
  adviserId?: string | undefined;
  adviserName?: string | undefined;
  failed?: { id: string; message: string }[] | undefined;
  succeeded?: string[] | undefined;
}

const sectionCourseListRowSchema = z.object({
  adviserId: z.string(),
  adviserName: z.string(),
  courseCode: z.string(),
  courseName: z.string(),
  id: z.string(),
  programCode: z.string(),
  sectionCode: z.string(),
  sectionId: z.string(),
  studentCount: z.number(),
  termCode: z.string(),
});

const sectionCourseRowsSchema = z.array(sectionCourseListRowSchema);

export type SectionCourseListRow = z.infer<typeof sectionCourseListRowSchema>;

const bulkOutcomeSchema = z.object({
  adviserId: z.string().optional(),
  adviserName: z.string().optional(),
  failed: z.array(z.object({ id: z.string(), message: z.string() })).optional(),
  status: z.enum(["changed", "unchanged"]),
  succeeded: z.array(z.string()).optional(),
}) satisfies z.ZodType<BulkOutcome>;

const bulkActionDataSchema = z.object({
  error: z.string().optional(),
  message: z.string().optional(),
  outcome: z.union([bulkOutcomeSchema, z.null()]).optional(),
});

type BulkActionData = z.infer<typeof bulkActionDataSchema>;

const actionResultSchema = z.object({
  data: bulkActionDataSchema.optional(),
  error: z.unknown().optional(),
  location: z.string().optional(),
  status: z.number().optional(),
  type: z.enum(["error", "failure", "redirect", "success"]),
});

type BulkPostResult =
  | { data: BulkActionData; type: "failure" }
  | { data: BulkActionData; type: "success" }
  | { type: "error" }
  | { type: "redirect" };

interface WriteOutcome {
  data?: BulkActionData;
  error?: string;
  failure?: BulkActionData;
  ok: boolean;
}

interface CacheWrite {
  optimistic: (current: SectionCourseListRow[]) => SectionCourseListRow[];
  queryKey: QueryKey;
  reconcile: (
    snapshot: SectionCourseListRow[],
    data: BulkActionData | undefined
  ) => SectionCourseListRow[] | null;
}

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const postBulkAssign = async (values: BulkValues) => {
  const body = new URLSearchParams({
    adviserId: values.adviserId,
    reason: values.reason,
  });

  for (const id of values.ids) {
    body.append("ids", id);
  }

  const sent = await settle(async () => {
    const response = await fetch("?/bulkAssign", {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize<BulkActionData, BulkActionData>(await response.text());
  });

  if (!sent.ok) {
    return { type: "error" } satisfies BulkPostResult;
  }

  const parsedResult = actionResultSchema.safeParse(sent.value);

  if (!parsedResult.success) {
    return { type: "error" } satisfies BulkPostResult;
  }

  const result = parsedResult.data;

  if (result.type === "redirect" && result.location !== undefined) {
    await applyAction({
      location: result.location,
      status: result.status ?? 303,
      type: "redirect",
    } satisfies ActionResult<BulkActionData, BulkActionData>);

    return { type: "redirect" } satisfies BulkPostResult;
  }

  if (result.type === "success" && result.data !== undefined) {
    return { data: result.data, type: "success" } satisfies BulkPostResult;
  }

  if (result.type === "failure" && result.data !== undefined) {
    return { data: result.data, type: "failure" } satisfies BulkPostResult;
  }

  return { type: "error" } satisfies BulkPostResult;
};

const resultOf = (result: BulkPostResult) => {
  if (result.type === "redirect") {
    const outcome: WriteOutcome = { ok: true };

    return outcome;
  }

  if (result.type === "success") {
    const outcome: WriteOutcome = { data: result.data, ok: true };

    return outcome;
  }

  if (result.type === "failure") {
    const outcome: WriteOutcome = { failure: result.data, ok: false };

    return outcome;
  }

  const outcome: WriteOutcome = {
    error: "Could not confirm the change. Reopen the page before trying again.",
    ok: false,
  };

  return outcome;
};

const settleCache = async (
  client: QueryClient,
  plan: CacheWrite,
  snapshot: SectionCourseListRow[],
  previous: { dataUpdatedAt: number } | undefined,
  result: BulkPostResult
) => {
  const filter = { exact: true, queryKey: plan.queryKey };
  let next: SectionCourseListRow[] | null = null;

  if (result.type === "success") {
    next = plan.reconcile(snapshot, result.data);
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

const writeCached = async (
  client: QueryClient,
  lockKey: string,
  values: BulkValues,
  plan: CacheWrite
) => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);

  if (locks.has(lockKey)) {
    return { error: "Wait for the current change to finish.", ok: false };
  }

  locks.add(lockKey);

  const filter = { exact: true, queryKey: plan.queryKey };
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<SectionCourseListRow[]>(plan.queryKey);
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

  const result = await postBulkAssign(values);

  if (snapshot !== undefined && stillCurrent()) {
    await settleCache(client, plan, snapshot, previous, result);
  }

  locks.delete(lockKey);

  return resultOf(result);
};

export const sectionCourseListOptions = (
  scope: SectionCourseScope,
  initialData: SectionCourseListRow[]
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    search: scope.search,
  });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/section-courses/list?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "Could not refresh the section courses. Reopen the list."
        );
      }

      const data: unknown = await response.json();
      const parsed = sectionCourseRowsSchema.safeParse(data);

      if (!parsed.success) {
        throw new Error("The refresh returned an unexpected shape.");
      }

      return parsed.data satisfies SectionCourseListRow[];
    },
    queryKey: [
      "section-courses",
      scope.userId,
      scope.role,
      scope.assignmentId,
      scope.search,
    ],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export interface BulkValues {
  adviserId: string;
  ids: string[];
  reason: string;
}

export const bulkAssignAdvisers = async (
  client: QueryClient,
  options: ReturnType<typeof sectionCourseListOptions>,
  values: BulkValues,
  adviserName: string
) =>
  await writeCached(
    client,
    `section-courses:${options.queryKey.join(":")}`,
    values,
    {
      optimistic: (rows) => {
        const selected = new Set(values.ids);

        return rows.map((row) =>
          selected.has(row.id) && adviserName !== ""
            ? { ...row, adviserId: values.adviserId, adviserName }
            : row
        );
      },
      reconcile: (rows, data) => {
        const outcome = bulkOutcomeSchema.safeParse(data?.outcome);

        if (
          !outcome.success ||
          outcome.data.status === "unchanged" ||
          outcome.data.succeeded === undefined
        ) {
          return null;
        }

        const succeeded = new Set(outcome.data.succeeded);

        if (succeeded.size === 0) {
          return null;
        }

        return rows.map((row) =>
          succeeded.has(row.id)
            ? {
                ...row,
                adviserId: outcome.data.adviserId ?? row.adviserId,
                adviserName: outcome.data.adviserName ?? row.adviserName,
              }
            : row
        );
      },
      queryKey: options.queryKey,
    }
  );
