import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { AcademicsRepository } from "./ports/academics-repository";

export const listPrograms = Effect.fn("academics.listPrograms")(
  function* listPrograms(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "program_hours_target",
      targetType: "program",
    });
    const repository = yield* AcademicsRepository;
    return yield* repository.listPrograms();
  }
);

/**
 * Any adviser assigned to the program sets the shared target.
 * The admin does not enter it. The target applies to every student in the
 * program who has not completed OJT.
 */
export const setProgramHoursTarget = Effect.fn(
  "academics.setProgramHoursTarget"
)(function* setProgramHoursTarget(input: {
  actor: Actor;
  id: string;
  minutes: number;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "program_hours_target",
    targetId: input.id,
    targetType: "program",
  });
  if (!Number.isInteger(input.minutes) || input.minutes <= 0) {
    return yield* validationError("Enter the target in whole minutes.");
  }
  const repository = yield* AcademicsRepository;
  return yield* repository.setProgramHoursTarget({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    id: input.id,
    minutes: input.minutes,
  });
});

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
