import { schoolDayCount } from "@core/modules/academics/domain/school-days";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsValidationError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";

export const countSchoolDays = Effect.fn("academics.countSchoolDays")(
  function* countSchoolDays(input: { actor: Actor; from: Date; to: Date }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });

    if (
      Number.isNaN(input.from.getTime()) ||
      Number.isNaN(input.to.getTime())
    ) {
      return yield* academicsValidationError("term_dates_invalid");
    }

    const repository = yield* AcademicsRepository;
    const calendar = yield* repository.readSchoolCalendar;

    return schoolDayCount({ ...calendar, from: input.from, to: input.to });
  }
);
