import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can manage programs.");

export const listPrograms = Effect.fn("academics.listPrograms")(
  function* listPrograms(input: { actor: Actor }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.listPrograms();
  }
);

export const setProgramOjtStart = Effect.fn("academics.setProgramOjtStart")(
  function* setProgramOjtStart(input: {
    actor: Actor;
    id: string;
    ojtStartYear: number;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.setProgramOjtStart({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      ojtStartYear: input.ojtStartYear,
    });
  }
);
