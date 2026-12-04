import { requireDataActor } from "@/routes/(employer)/employer/employer-action.server.js";
import {
  readApplications,
  toApplicationStatus,
} from "@/routes/(employer)/employer/employer-reads.server.js";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const actor = await requireDataActor(locals, url);
  const search = (url.searchParams.get("search") ?? "").trim();
  const status = toApplicationStatus(url.searchParams.get("status") ?? "");

  return Response.json(await readApplications(actor, search, status), {
    headers: { "cache-control": "private, no-store" },
  });
};
