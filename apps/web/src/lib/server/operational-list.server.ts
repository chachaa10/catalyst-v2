import { error } from "@sveltejs/kit";
import { Schema } from "effect";

import { requireAdmin } from "#lib/server/admin.server.ts";

const isList = Schema.is(Schema.Literals(["enrollments", "assignments"]));

export const operationalInput = async (
  request: Request,
  url: URL,
  params: { id: string; list: string }
) => {
  const { actor } = await requireAdmin(request.headers);

  if (!isList(params.list)) {
    error(404, "List not found.");
  }

  if (url.searchParams.has("columns")) {
    error(400, "Custom columns are unavailable.");
  }

  return {
    actor,
    kind: params.list,
    term: params.id,
    search: url.searchParams.get("search")?.trim() ?? "",
  };
};
