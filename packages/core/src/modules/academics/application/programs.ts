import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import { AcademicsRepository } from "./ports/academics-repository";

export const listPrograms = Effect.fn("academics.listPrograms")(
  function* listPrograms(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "program",
    });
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
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "course",
      targetId: input.id,
      targetType: "program",
    });
    const repository = yield* AcademicsRepository;
    return yield* repository.setProgramOjtStart({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      ojtStartYear: input.ojtStartYear,
    });
  }
);
