import { queryOptions } from "@tanstack/svelte-query";

import type { PostingBoard } from "./postings.server.js";

export interface PostingScope {
  assignmentId: string;
  role: string;
  userId: string;
}

/**
 * The list starts from SvelteKit `load`. Only a changed search term reaches
 * TanStack Query, with a key that carries the actor scope and the term.
 */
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
    queryFn: async ({ signal }): Promise<PostingBoard> => {
      const response = await fetch(`/student/postings/search?${params}`, {
        signal,
      });
      if (!response.ok || response.redirected) {
        throw new Error(
          "The postings could not refresh. Reopen Find a company."
        );
      }
      return response.json();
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
