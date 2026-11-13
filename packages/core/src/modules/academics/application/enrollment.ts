import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can assign a section course.");

export const assignSectionCourse = Effect.fn("academics.assignSectionCourse")(
  function* assignSectionCourse(input: {
    actor: Actor;
    profileId: string;
    sectionCourseId: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.assignSectionCourse({
      actorId: input.actor.userId,
      profileId: input.profileId,
      sectionCourseId: input.sectionCourseId,
    });
  }
);
