import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import {
  firstFieldErrorMessage,
  ProfileValidationError,
  validatePersonalInput,
} from "@core/modules/students/domain/profile";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

export const saveStudentPersonal = Effect.fn("students.saveStudentPersonal")(
  function* saveStudentPersonal(input: {
    actor: Actor;
    address: string;
    bio?: string | undefined;
    phoneNumber: string;
    postalCode: string;
  }) {
    yield* authorize({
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
        code: "VALIDATION",
        fieldErrors: validated.fieldErrors,
        message: firstFieldErrorMessage(
          validated.fieldErrors,
          "Check the personal information and try again."
        ),
      });
    }

    const repository = yield* StudentsRepository;

    return yield* repository.saveStudentPersonal({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      address: validated.value.address,
      bio: validated.value.bio,
      phoneNumber: validated.value.phoneNumber,
      postalCode: validated.value.postalCode,
    });
  }
);
