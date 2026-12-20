import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsValidationError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

export const listCourses = Effect.fn("academics.listCourses")(
  function* listCourses(input: { actor: Actor }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listCourses;
  }
);

export const updateCourseHours = Effect.fn("academics.updateCourseHours")(
  function* updateCourseHours(input: {
    actor: Actor;
    hours: number;
    id: string;
  }) {
    yield* authorizeAcademics({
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
      return yield* academicsValidationError("hours_out_of_range");
    }

    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "update_course_hours",
      repository.updateCourseHours({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        hours: input.hours,
        id: input.id,
      })
    );
  }
);
