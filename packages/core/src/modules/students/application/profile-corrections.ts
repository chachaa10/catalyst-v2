import {
  buildCorrectionRequest,
  correctionCurrentValues,
  ProfileValidationError,
} from "@core/modules/students/domain/profile";
import type { CorrectionDraftValues } from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const createAccountCorrection = Effect.fn(
  "students.createAccountCorrection"
)(function* createAccountCorrection(input: {
  actor: Actor;
  draft: CorrectionDraftValues;
}) {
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

  const built = buildCorrectionRequest(
    correctionCurrentValues(snapshot),
    input.draft
  );

  if (Object.keys(built.fieldErrors).length > 0) {
    return yield* new ProfileValidationError({
      fieldErrors: built.fieldErrors,
      transient: false,
    });
  }

  return yield* inStudentTransaction(
    "could_not_save_the_correction_request",
    Effect.gen(function* createAccountCorrectionTransaction() {
      const outcome = yield* repository.createAccountCorrection({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        previousValues: built.previousValues,
        proposedChanges: built.proposedChanges,
        reason: (input.draft.reason ?? "").trim(),
        recordVersion: 1,
      });

      yield* recordStudentAudits(
        outcome.auditEvents,
        "could_not_save_the_correction_request"
      );

      return outcome.correction;
    })
  );
});
