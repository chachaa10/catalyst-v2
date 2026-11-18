import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { schoolDayCount } from "../domain/school-days";
import { AcademicsRepository } from "./ports/academics-repository";

/**
 * Count the school days between two dates.
 * A weekend, a holiday, and a term break stay outside the count (BR-031).
 */
export const countSchoolDays = Effect.fn("academics.countSchoolDays")(
  function* countSchoolDays(input: { actor: Actor; from: Date; to: Date }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });
    if (
      Number.isNaN(input.from.getTime()) ||
      Number.isNaN(input.to.getTime())
    ) {
      return yield* validationError("Enter valid start and end dates.");
    }
    const repository = yield* AcademicsRepository;
    const calendar = yield* repository.readSchoolCalendar();
    return schoolDayCount({ ...calendar, from: input.from, to: input.to });
  }
);
