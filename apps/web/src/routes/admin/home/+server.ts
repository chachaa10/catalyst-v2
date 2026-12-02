import { readAdminHomeView, requestAdminActor } from "../home.server.js";

/**
 * The interactive refresh for Admin Home. The first render comes from the
 * page load. This GET is private and request-scoped: the actor and the read
 * permission are checked on every call. It is never served from a shared
 * cache.
 */
export const GET = async ({ locals }) => {
  const actor = await requestAdminActor(locals);
  const view = await readAdminHomeView(actor);
  return Response.json(view, {
    headers: { "cache-control": "private, no-store" },
  });
};
