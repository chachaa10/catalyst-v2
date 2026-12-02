import { requestAdminActor } from "../../home.server.js";
import { readStaffData } from "../staff-data.server.js";

/** Private, request-scoped refresh for the staff list. Never shared. */
export const GET = async ({ locals }) => {
  const actor = await requestAdminActor(locals);
  const data = await readStaffData(actor);
  return Response.json(data, {
    headers: { "cache-control": "private, no-store" },
  });
};
