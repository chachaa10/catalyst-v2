import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import { buildProfileView } from "@core/modules/students/domain/profile";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

export const readStudentProfile = Effect.fn("students.readStudentProfile")(
  function* readStudentProfile(input: {
    actor: Actor;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;
    const snapshot = yield* repository.readProfileSnapshot(input.actor.userId);

    if (snapshot === null) {
      return yield* notFoundError("Student record not found.");
    }

    const photoMaxBytes = yield* repository.readImageMaxBytes;

    return buildProfileView(snapshot, photoMaxBytes);
  }
);
