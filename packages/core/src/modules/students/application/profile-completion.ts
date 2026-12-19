import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import {
  onboardingSummaryOf,
  ProfileValidationError,
} from "@core/modules/students/domain/profile";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

export const completeStudentOnboarding = Effect.fn(
  "students.completeStudentOnboarding"
)(function* completeStudentOnboarding(input: {
  actor: Actor;
}) {
  yield* authorize({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetType: "user",
  });
  const repository = yield* StudentsRepository;
  const snapshot = yield* repository.readProfileSnapshot(input.actor.userId);

  if (snapshot === null) {
    return yield* notFoundError("Student record not found.");
  }

  const summary = onboardingSummaryOf(snapshot);

  if (summary.phoneNumber.length === 0) {
    return yield* new ProfileValidationError({
      code: "VALIDATION",
      fieldErrors: {
        phoneNumber: "Enter your phone number before finishing onboarding.",
      },
      message: "Enter your phone number before finishing onboarding.",
    });
  }

  return summary;
});
