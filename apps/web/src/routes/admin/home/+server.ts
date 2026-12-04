import {
  readAdminHomeView,
  requestAdminActor,
} from "@/routes/admin/home.server.js";

import type { RequestEvent } from "./$types";

export const GET = async ({ locals }: RequestEvent) => {
  const actor = await requestAdminActor(locals);
  const view = await readAdminHomeView(actor);

  return Response.json(view, {
    headers: { "cache-control": "private, no-store" },
  });
};
