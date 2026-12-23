import {
  ProfileValidationError,
  validatePersonalInput,
  isValidDateOnly,
} from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const saveStudentPersonal = Effect.fn("students.saveStudentPersonal")(
  function* saveStudentPersonal(input: {
    actor: Actor;
    birthday?: string | undefined;
    gender?: string | undefined;
    address: string;
    bio?: string | undefined;
    phoneNumber: string;
    postalCode: string;
  }) {
    yield* authorizeStudent({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });

    const validated = validatePersonalInput({
      address: input.address,
      bio: input.bio,
      phoneNumber: input.phoneNumber,
      postalCode: input.postalCode,
    });

    const today = yield* DateTime.nowAsDate;
    const gender = input.gender?.trim();

    if (
      input.birthday !== undefined &&
      (!isValidDateOnly(input.birthday) ||
        input.birthday >= today.toISOString().slice(0, 10))
    ) {
      validated.fieldErrors["birthday"] = "enter_valid_birthday";
    }

    if (gender !== undefined && (gender === "" || gender.length > 50)) {
      validated.fieldErrors["gender"] =
        gender === "" ? "enter_gender" : "keep_gender_short";
    }

    if (Object.keys(validated.fieldErrors).length > 0) {
      return yield* new ProfileValidationError({
        fieldErrors: validated.fieldErrors,
        transient: false,
      });
    }

    const repository = yield* StudentsRepository;

    return yield* inStudentTransaction(
      "could_not_save_your_personal_information",
      Effect.gen(function* saveStudentPersonalTransaction() {
        const outcome = yield* repository.saveStudentPersonal({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          birthday: input.birthday,
          gender,
          address: validated.value.address,
          bio: validated.value.bio,
          phoneNumber: validated.value.phoneNumber,
          postalCode: validated.value.postalCode,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_your_personal_information"
        );

        return { changes: outcome.changes };
      })
    );
  }
);
