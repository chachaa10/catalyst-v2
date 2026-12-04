import type { ProgramRow } from "@core/modules/academics/domain/academics";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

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

    const programs: ProgramRow[] = yield* repository.listPrograms;

    return programs satisfies ProgramRow[];
  }
);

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
