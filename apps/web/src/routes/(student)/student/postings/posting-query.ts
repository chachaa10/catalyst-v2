import { queryOptions } from "@tanstack/svelte-query";

import type { PostingBoard } from "./postings.server.js";

interface OjtResultMarker {
  ok: boolean;
}

const isOjtResult = (value: unknown): value is OjtResultMarker =>
  typeof value === "object" &&
  value !== null &&
  "ok" in value &&
  typeof value.ok === "boolean";

const isPostingBoard = (value: unknown): value is PostingBoard =>
  typeof value === "object" &&
  value !== null &&
  "appliedPostingIds" in value &&
  Array.isArray(value.appliedPostingIds) &&
  "applicationsOk" in value &&
  typeof value.applicationsOk === "boolean" &&
  "postings" in value &&
  isOjtResult(value.postings) &&
  "search" in value &&
  typeof value.search === "string" &&
  "student" in value &&
  isOjtResult(value.student) &&
  "studentOk" in value &&
  typeof value.studentOk === "boolean";

export interface PostingScope {
  assignmentId: string;
  role: string;
  userId: string;
}

export const postingBoardOptions = (
  scope: PostingScope,
  board: PostingBoard,
  initialData?: PostingBoard
) => {
  const params = new URLSearchParams({
    assignment: scope.assignmentId,
    search: board.search,
  });

  return queryOptions({
    gcTime: 5 * 60_000,
    initialData,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/student/postings/search?${params}`, {
        signal,
      });

      if (!response.ok || response.redirected) {
        throw new Error(
          "The postings could not refresh. Reopen Find a company."
        );
      }

      const data: unknown = await response.json();

      if (!isPostingBoard(data)) {
        throw new Error(
          "The postings could not refresh. Reopen Find a company."
        );
      }

      return data;
    },
    queryKey: [
      "student",
      "postings",
      scope.userId,
      scope.role,
      scope.assignmentId,
      board.search,
    ],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  });
};
