import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import {
  buildCorrectionRequest,
  correctionCurrentValues,
  firstFieldErrorMessage,
  ProfileValidationError,
} from "@core/modules/students/domain/profile";
import type { CorrectionDraftValues } from "@core/modules/students/domain/profile";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

export const createAccountCorrection = Effect.fn(
  "students.createAccountCorrection"
)(function* createAccountCorrection(input: {
  actor: Actor;
  draft: CorrectionDraftValues;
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

  const built = buildCorrectionRequest(
    correctionCurrentValues(snapshot),
    input.draft
  );

  if (Object.keys(built.fieldErrors).length > 0) {
    return yield* new ProfileValidationError({
      code: "VALIDATION",
      fieldErrors: built.fieldErrors,
      message: firstFieldErrorMessage(
        built.fieldErrors,
        "Check the correction request and try again."
      ),
    });
  }

  return yield* repository.createAccountCorrection({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    previousValues: built.previousValues,
    proposedChanges: built.proposedChanges,
    reason: (input.draft.reason ?? "").trim(),
    recordVersion: 1,
  });
});
