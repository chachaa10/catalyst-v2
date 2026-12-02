import type { Session } from "@catalyst-v2/auth";
import type { Actor } from "@catalyst-v2/core/identity";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

/**
 * One actor lookup per request. Loads seed the actor that the root layout
 * already resolved; actions and private endpoints reuse the same value instead
 * of resolving the session and the role assignment a second time.
 */
const byRequest = new WeakMap<object, Promise<Actor>>();

export const rememberAdviserActor = (locals: object, actor: Actor): Actor => {
  byRequest.set(locals, Promise.resolve(actor));
  return actor;
};

export const adviserActor = async (locals: {
  session: Session | null;
}): Promise<Actor> => {
  const remembered = byRequest.get(locals);
  if (remembered) {
    const actor = await remembered;
    if (actor.role !== "adviser") {
      throw new Error("The remembered actor holds another role.");
    }
    return actor;
  }
  const pending = actorForRequest(locals.session, "adviser");
  byRequest.set(locals, pending);
  return pending;
};
