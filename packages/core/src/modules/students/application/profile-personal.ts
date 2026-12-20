import {
  ProfileValidationError,
  validatePersonalInput,
} from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const saveStudentPersonal = Effect.fn("students.saveStudentPersonal")(
  function* saveStudentPersonal(input: {
    actor: Actor;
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
