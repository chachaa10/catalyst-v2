import {
  onboardingSummaryOf,
  ProfileValidationError,
  isValidSex,
} from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError } from "./student-errors";
import { authorizeStudent } from "./transaction";

export const completeStudentOnboarding = Effect.fn(
  "students.completeStudentOnboarding"
)(function* completeStudentOnboarding(input: { actor: Actor }) {
  yield* authorizeStudent({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetType: "user",
  });
  const repository = yield* StudentsRepository;
  const snapshot = yield* repository.readProfileSnapshot(input.actor.userId);

  if (snapshot === null) {
    return yield* studentNotFoundError("student_record_not_found");
  }

  const summary = onboardingSummaryOf(snapshot);

  const fieldErrors: ProfileValidationError["fieldErrors"] = {};

  if (snapshot.account.birthday === null) {
    fieldErrors["birthday"] = "enter_valid_birthday";
  }

  const sex = (snapshot.account.sex ?? "").trim();

  if (sex === "") {
    fieldErrors["sex"] = "enter_sex";
  } else if (!isValidSex(sex)) {
    fieldErrors["sex"] = "invalid_sex";
  }

  if (summary.phoneNumber.length === 0) {
    fieldErrors["phoneNumber"] = "phone_number_required_onboarding";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return yield* new ProfileValidationError({ fieldErrors, transient: false });
  }

  return summary;
});
