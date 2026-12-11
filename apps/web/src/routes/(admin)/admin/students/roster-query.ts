import type { StudentRow } from "@catalyst-v2/core/students";
import type { QueryClient, QueryKey } from "@tanstack/svelte-query";
import { queryOptions } from "@tanstack/svelte-query";
import { z } from "zod";

import { postAction } from "@/routes/admin/terms/form-action.js";

export interface RosterScope {
  userId: string;
  role: string;
  assignmentId: string;
}

interface AccountBatch {
  rows: { studentId: string }[];
  created: number;
}

interface RosterActionData {
  readonly batch?: AccountBatch;
  readonly unchanged?: boolean;
}

interface RosterCachePlan {
  readonly queryKey: QueryKey;
  readonly optimistic: (current: StudentRow[]) => StudentRow[];
  readonly reconcile: (
    snapshot: StudentRow[],
    data: RosterActionData | undefined
  ) => StudentRow[] | null;
}

interface RosterWriteOutcome {
  readonly data?: RosterActionData;
  readonly error?: string;
  readonly failure?: RosterActionData;
  readonly ok: boolean;
}

type RosterPostResult = Awaited<ReturnType<typeof postAction>>;

const studentRowSchema = z.object({
  accountState: z.enum(["active", "deactivated", "none"]),
  email: z.string(),
  id: z.string(),
  name: z.string(),
  placementState: z.enum(["active", "completed", "ended", "none"]),
  programCode: z.string(),
  sectionCode: z.string(),
  sectionCourse: z.string(),
  sectionCourseId: z.string(),
  studentId: z.string(),
  userId: z.string().nullable(),
  yearLevel: z.number(),
});

const accountBatchSchema = z.object({
  rows: z.array(z.object({ studentId: z.string() })),
  created: z.number(),
});

const rosterActionSchema = z.object({
  batch: accountBatchSchema.optional(),
  unchanged: z.boolean().optional(),
});

const isStudentRow = (value: unknown): value is StudentRow =>
  studentRowSchema.safeParse(value).success;

const isAccountBatch = (value: unknown): value is AccountBatch =>
  accountBatchSchema.safeParse(value).success;

const isRosterActionData = (value: unknown): value is RosterActionData =>
  rosterActionSchema.safeParse(value).success;

const activeWrites = new WeakMap<QueryClient, Set<string>>();

const setDataOptions = (updatedAt: number | undefined) =>
  updatedAt === undefined ? undefined : { updatedAt };

const reconcileCache = async (
  client: QueryClient,
  plan: RosterCachePlan,
  filter: { readonly exact: true; readonly queryKey: QueryKey },
  snapshot: StudentRow[],
  previous: { readonly dataUpdatedAt: number } | undefined,
  result: RosterPostResult
) => {
  const data =
    result?.type === "success" && isRosterActionData(result.data)
      ? result.data
      : undefined;

  const next = data === undefined ? null : plan.reconcile(snapshot, data);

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

const outcomeOf = (result: RosterPostResult) => {
  if (result?.type === "redirect") {
    return { ok: true } satisfies RosterWriteOutcome;
  }

  if (result?.type === "success") {
    const data = isRosterActionData(result.data) ? result.data : undefined;

    return (
      data === undefined ? { ok: true } : { data, ok: true }
    ) satisfies RosterWriteOutcome;
  }

  if (result?.type === "failure") {
    const failure = isRosterActionData(result.data) ? result.data : undefined;

    return (
      failure === undefined ? { ok: false } : { failure, ok: false }
    ) satisfies RosterWriteOutcome;
  }

  return {
    error: "Could not confirm the change. Reopen the page before trying again.",
    ok: false,
  } satisfies RosterWriteOutcome;
};

const writeRosterCache = async (
  client: QueryClient,
  lockKey: string,
  action: string,
  values: { profileIds: string[] },
  plan: RosterCachePlan
) => {
  const locks = activeWrites.get(client) ?? new Set<string>();
  activeWrites.set(client, locks);

  if (locks.has(lockKey)) {
    return { error: "Wait for the current change to finish.", ok: false };
  }

  locks.add(lockKey);

  const filter = { exact: true, queryKey: plan.queryKey } as const;
  const entry = client.getQueryCache().find(filter);
  await client.cancelQueries(filter);
  const previous = client.getQueryState<StudentRow[]>(plan.queryKey);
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
    await reconcileCache(client, plan, filter, snapshot, previous, result);
  }

  locks.delete(lockKey);

  return outcomeOf(result);
};

export const rosterOptions = (
  scope: RosterScope,
  initialData: StudentRow[]
) => {
  const params = new URLSearchParams({ assignment: scope.assignmentId });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/admin/students/roster?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the roster. Reopen Students.");
      }

      const value: unknown = await response.json();

      if (!Array.isArray(value) || !value.every(isStudentRow)) {
        throw new Error("Could not refresh the roster. Reopen Students.");
      }

      return value;
    },
    queryKey: ["students", scope.userId, scope.role, scope.assignmentId],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};

export const createAccounts = async (
  client: QueryClient,
  options: ReturnType<typeof rosterOptions>,
  profileIds: string[]
) =>
  await writeRosterCache(
    client,
    "students:accounts",
    "?/createAccounts",
    { profileIds },
    {
      optimistic: (rows) => {
        const selected = new Set(profileIds);

        return rows.map((row) =>
          selected.has(row.id) && row.accountState === "none"
            ? { ...row, accountState: "active" as const }
            : row
        );
      },
      reconcile: (rows, data) => {
        if (data?.unchanged === true) {
          return null;
        }

        const batch: unknown = data?.batch;

        if (!isAccountBatch(batch) || batch.created === 0) {
          return null;
        }

        const created = new Set(batch.rows.map((row) => row.studentId));

        if (created.size === 0) {
          return null;
        }

        return rows.map((row) =>
          created.has(row.studentId)
            ? { ...row, accountState: "active" as const }
            : row
        );
      },
      queryKey: options.queryKey,
    }
  );
