import { schoolDayCount } from "@core/modules/academics/domain/school-days";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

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
    const calendar = yield* repository.readSchoolCalendar;

    return schoolDayCount({ ...calendar, from: input.from, to: input.to });
  }
);
