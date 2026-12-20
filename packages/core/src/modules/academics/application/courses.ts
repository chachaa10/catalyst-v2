import type { AppServices } from "@core/layers";
import type { CourseRow } from "@core/modules/academics/domain/academics";
import { authorize } from "@core/modules/identity/identity.public";
import type { IdentityError } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

export const listCourses: (input: {
  actor: Actor;
}) => Effect.Effect<CourseRow[], AppError | IdentityError, AppServices> =
  Effect.fn("academics.listCourses")(function* listCourses(input: {
    actor: Actor;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listCourses;
  });

export const updateCourseHours: (input: {
  actor: Actor;
  hours: number;
  id: string;
}) => Effect.Effect<CourseRow, AppError | IdentityError, AppServices> =
  Effect.fn("academics.updateCourseHours")(function* updateCourseHours(input: {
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
      const failure: AppError = validationError(
        "The hours must be a whole number from 1 to 1000."
      );

      return yield* failure;
    }

    const repository = yield* AcademicsRepository;

    return yield* repository.updateCourseHours({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      hours: input.hours,
      id: input.id,
    });
  });
