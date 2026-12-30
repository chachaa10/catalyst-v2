import type { ProgramRow } from "@core/modules/academics/domain/academics";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  academicsForbiddenError,
  academicsValidationError,
} from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

export const listPrograms = Effect.fn("academics.listPrograms")(
  function* listPrograms(input: { actor: Actor }) {
    yield* authorizeAcademics({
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
  yield* authorizeAcademics({
    action: "update",
    actor: input.actor,
    resource: "course",
    targetId: input.id,
    targetType: "program",
  });

  if (input.actor.role !== "admin") {
    return yield* academicsForbiddenError("action_not_allowed");
  }

  if (!Number.isInteger(input.minutes) || input.minutes <= 0) {
    return yield* academicsValidationError("minutes_invalid");
  }

  const repository = yield* AcademicsRepository;

  return yield* inAcademicsTransaction(
    "set_program_hours_target",
    repository.setProgramHoursTarget({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      minutes: input.minutes,
    })
  );
});

export const setProgramOjtStart = Effect.fn("academics.setProgramOjtStart")(
  function* setProgramOjtStart(input: {
    actor: Actor;
    id: string;
    ojtStartYear: number;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "course",
      targetId: input.id,
      targetType: "program",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "set_program_ojt_start",
      repository.setProgramOjtStart({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        ojtStartYear: input.ojtStartYear,
      })
    );
  }
);
