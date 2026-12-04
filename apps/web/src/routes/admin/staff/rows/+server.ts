import type { RequestHandler } from "@sveltejs/kit";

import { requestAdminActor } from "@/routes/admin/home.server.js";
import { readStaffData } from "@/routes/admin/staff/staff-data.server.js";

export const GET: RequestHandler = async ({ locals }) => {
  const actor = await requestAdminActor(locals);
  const data = await readStaffData(actor);

  return Response.json(data, {
    headers: { "cache-control": "private, no-store" },
  });
};
