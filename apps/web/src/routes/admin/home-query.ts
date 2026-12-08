import { queryOptions } from "@tanstack/svelte-query";

import type { AdminHomeView } from "./home-view.js";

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

const isAdminHomeView = (value: unknown): value is AdminHomeView =>
  isRecord(value) &&
  Array.isArray(value["blockedStaff"]) &&
  Array.isArray(value["cards"]) &&
  isRecord(value["counts"]) &&
  Array.isArray(value["failedNotices"]) &&
  isRecord(value["nextAction"]) &&
  Array.isArray(value["setupChecks"]) &&
  typeof value["unreadNotices"] === "number";

export interface HomeScope {
  assignmentId: string;
  role: string;
  userId: string;
}

export const adminHomeOptions = (
  scope: HomeScope,
  initialData: AdminHomeView
) =>
  queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch("/admin/home", {
        headers: { accept: "application/json" },
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error("Could not refresh the queues. Reopen Home.");
      }

      const data: unknown = await response.json();

      if (!isAdminHomeView(data)) {
        throw new Error("Could not refresh the queues. Reopen Home.");
      }

      return data;
    },
    queryKey: ["admin-home", scope.userId, scope.role, scope.assignmentId],
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
