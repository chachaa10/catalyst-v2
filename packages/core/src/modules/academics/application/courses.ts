import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { AcademicsRepository } from "./ports/academics-repository";

export const listCourses = Effect.fn("academics.listCourses")(
  function* listCourses(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "course",
    });
    const repository = yield* AcademicsRepository;
    return yield* repository.listCourses();
  }
);

/**
 * Save the OJT hours for one program.
 * A live placement keeps the hours that it copied at the start.
 */
export const updateCourseHours = Effect.fn("academics.updateCourseHours")(
  function* updateCourseHours(input: {
    actor: Actor;
    hours: number;
    id: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "course",
      targetId: input.id,
      targetType: "course",
    });
    if (
      !Number.isInteger(input.hours) ||
      input.hours < 1 ||
      input.hours > 1000
    ) {
      return yield* validationError(
        "The hours must be a whole number from 1 to 1000."
      );
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.updateCourseHours({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      hours: input.hours,
      id: input.id,
    });
  }
);
