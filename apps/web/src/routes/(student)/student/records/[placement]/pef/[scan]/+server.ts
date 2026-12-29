import { downloadPef } from "#lib/server/ojt/pef.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await requireStudent(locals);

  return await downloadPef(actor, params.placement, params.scan);
};
