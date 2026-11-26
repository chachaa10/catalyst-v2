import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import { AcademicsRepository } from "./ports/academics-repository";

export const assignSectionCourse = Effect.fn("academics.assignSectionCourse")(
  function* assignSectionCourse(input: {
    actor: Actor;
    profileId: string;
    sectionCourseId: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "enrollment",
      targetId: input.profileId,
      targetType: "student_profile",
    });
    const repository = yield* AcademicsRepository;
    return yield* repository.assignSectionCourse({
      actorId: input.actor.userId,
      profileId: input.profileId,
      sectionCourseId: input.sectionCourseId,
    });
  }
);
