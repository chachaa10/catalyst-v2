import { buildProfileView } from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError } from "./student-errors";
import { authorizeStudent } from "./transaction";

export const readStudentProfile = Effect.fn("students.readStudentProfile")(
  function* readStudentProfile(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;
    const snapshot = yield* repository.readProfileSnapshot(input.actor.userId);

    if (snapshot === null) {
      return yield* studentNotFoundError("student_record_not_found");
    }

    const photoMaxBytes = yield* repository.readImageMaxBytes;

    return buildProfileView(snapshot, photoMaxBytes);
  }
);
