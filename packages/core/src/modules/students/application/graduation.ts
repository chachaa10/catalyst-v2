import { isValidDateOnly } from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { studentEnrollmentRuleError } from "./errors/enrollment-rule";
import { StudentsRepository } from "./ports/students-repository";
import { studentForbiddenError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

const officialDate = Schema.String.check(Schema.makeFilter(isValidDateOnly));

export const graduationProblemForEligibility = Effect.fn(
  "students.graduationProblemForEligibility"
)(function* graduationProblemForEligibility(input: {
  date: string;
  eligible: boolean;
}) {
  if (!input.eligible) {
    return "Complete the required OJT before marking the student graduated.";
  }

  const now = yield* DateTime.now;

  const today = DateTime.formatIsoDate(
    DateTime.setZoneOffset(now, 8 * 60 * 60 * 1000)
  );

  if (!Schema.is(officialDate)(input.date) || input.date > today) {
    return "Enter a valid official graduation date in YYYY-MM-DD format, no later than today.";
  }

  return null;
});

export const graduationProblem = Effect.fn("students.graduationProblem")(
  function* graduationProblem(input: {
    profileId: string | null;
    programId: string;
    termId: string;
    date: string;
  }) {
    const repository = yield* StudentsRepository;
    const eligible = yield* repository.canGraduate(input);

    return yield* graduationProblemForEligibility({
      date: input.date,
      eligible,
    });
  }
);

const dateAdministrator = Effect.fn("students.dateAdministrator")(
  function* dateAdministrator(actor: Actor) {
    if (actor.role !== "admin") {
      return yield* studentForbiddenError("action_not_allowed");
    }

    yield* authorizeStudent({
      actor,
      action: "update",
      resource: "student",
      targetType: "student",
    });

    return yield* StudentsRepository;
  }
);

export const missingGraduationDates = Effect.fn(
  "students.missingGraduationDates"
)(function* missingGraduationDates(actor: Actor) {
  const repository = yield* dateAdministrator(actor);

  return yield* repository.missingDates;
});

export const verifyGraduationDate = Effect.fn("students.verifyGraduationDate")(
  function* verifyGraduationDate(input: {
    actor: Actor;
    slug: string;
    date: string;
    verified: boolean;
  }) {
    const { actor, slug, date } = input;
    const repository = yield* dateAdministrator(actor);

    const today = DateTime.formatIsoDate(
      DateTime.setZoneOffset(yield* DateTime.now, 28_800_000)
    );

    if (!input.verified || !Schema.is(officialDate)(date) || date > today) {
      return yield* studentEnrollmentRuleError(
        "Verify the official graduation date and enter a date no later than today."
      );
    }

    return yield* inStudentTransaction(
      "could_not_save_the_student",
      Effect.gen(function* verifyDateTransaction() {
        const name = yield* repository.verifyDate(
          slug,
          DateTime.toDateUtc(DateTime.makeUnsafe(date))
        );

        if (name === null) {
          return yield* studentEnrollmentRuleError(
            "This enrollment no longer needs a date. Refresh the roster."
          );
        }

        yield* recordStudentAudits(
          [
            {
              action: "student.graduation_date_verified",
              actorId: actor.userId,
              actorRole: actor.role,
              targetType: "enrollment",
              targetId: slug,
              outcome: "done",
              metadata: { graduationDate: date },
            },
          ],
          "could_not_save_the_student"
        );

        return name;
      })
    );
  }
);
