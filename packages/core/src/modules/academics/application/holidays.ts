import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

export const listHolidays = Effect.fn("academics.listHolidays")(
  function* listHolidays(input: { actor: Actor; termId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listHolidays(input.termId);
  }
);

export const addHoliday = Effect.fn("academics.addHoliday")(
  function* addHoliday(input: {
    actor: Actor;
    date: Date;
    name: string;
    termId: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "term",
    });

    if (Number.isNaN(input.date.getTime())) {
      return yield* validationError("Enter a valid date.") satisfies AppError;
    }

    const repository = yield* AcademicsRepository;

    return yield* repository.addHoliday({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      date: input.date,
      name: input.name,
      termId: input.termId,
    });
  }
);

export const removeHoliday = Effect.fn("academics.removeHoliday")(
  function* removeHoliday(input: { actor: Actor; id: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "holiday",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.removeHoliday({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
    });
  }
);
