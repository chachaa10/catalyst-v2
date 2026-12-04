import type { Actor } from "@catalyst-v2/core/identity";
import type { RequestEvent } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

type RequestLocals = RequestEvent["locals"];

const byRequest = new WeakMap<RequestLocals, Promise<Actor>>();

export const rememberAdviserActor = (locals: RequestLocals, actor: Actor) => {
  byRequest.set(locals, Promise.resolve(actor));

  return actor;
};

export const adviserActor = async (locals: RequestLocals) => {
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

  return await pending;
};
