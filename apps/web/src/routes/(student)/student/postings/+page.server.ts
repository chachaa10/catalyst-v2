import type { PageServerLoad } from "./$types";
import { loadPostingBoard } from "./postings.server.js";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();
  const programScope = url.searchParams.get("scope") === "all" ? "all" : "mine";
  const board = await loadPostingBoard(actor, search, programScope);

  return {
    ...board,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;
