import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { PRACTICUM_COURSES, PROGRAMS } from "../catalog";

export const getCatalog = Effect.fn("academics.getCatalog")(
  function* getCatalog(input: { actor: Actor }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read the catalog.");
    }
    return {
      courses: PRACTICUM_COURSES.map((course) => ({ ...course })),
      programs: PROGRAMS.map((program) => ({ ...program })),
    };
  }
);
