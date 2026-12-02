import { guardRole } from "../../../lib/server/role-guard";
import type { LayoutServerLoad } from "./$types";
import { rememberAdviserActor } from "./adviser-request.server.js";

export const load = (async ({ locals, parent }) => {
  const data = await parent();
  const guarded = guardRole(data, "adviser");
  rememberAdviserActor(locals, guarded.actor);
  return guarded;
}) satisfies LayoutServerLoad;
