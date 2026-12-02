import { requestAdminActor } from "../../home.server.js";
import { readDataRequests } from "../data-requests.server.js";

/** Private, request-scoped refresh for the request list. */
export const GET = async ({ locals, url }) => {
  const actor = await requestAdminActor(locals);
  const rows = await readDataRequests(
    actor,
    url.searchParams.get("status") ?? ""
  );
  return Response.json(rows, {
    headers: { "cache-control": "private, no-store" },
  });
};
