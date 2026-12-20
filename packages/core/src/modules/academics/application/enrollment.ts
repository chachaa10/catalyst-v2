import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

export const assignSectionCourse = Effect.fn("academics.assignSectionCourse")(
  function* assignSectionCourse(input: {
    actor: Actor;
    profileId: string;
    sectionCourseId: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "enrollment",
      targetId: input.profileId,
      targetType: "student_profile",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "assign_section_course",
      repository.assignSectionCourse({
        actorId: input.actor.userId,
        profileId: input.profileId,
        sectionCourseId: input.sectionCourseId,
      })
    );
  }
);
