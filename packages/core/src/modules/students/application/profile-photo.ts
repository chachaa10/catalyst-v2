import {
  ProfileValidationError,
  validateProfilePhotoCandidate,
} from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

const storedFileKey = /^files\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/u;

export const validateProfilePhotoUpload = Effect.fn(
  "students.validateProfilePhotoUpload"
)(function* validateProfilePhotoUpload(input: {
  actor: Actor;
  bytes: Uint8Array;
  declaredType: string;
  fileName: string;
  sizeBytes: number;
}) {
  yield* authorizeStudent({
    action: "update",
    actor: input.actor,
    resource: "account",
    targetType: "user",
  });
  const repository = yield* StudentsRepository;
  const maxBytes = yield* repository.readImageMaxBytes;

  const checked = validateProfilePhotoCandidate({
    bytes: input.bytes,
    declaredType: input.declaredType,
    fileName: input.fileName,
    maxBytes,
    sizeBytes: input.sizeBytes,
  });

  if (checked.value === null) {
    return yield* new ProfileValidationError({
      fieldErrors: checked.fieldErrors,
      photoMaxBytes: maxBytes,
      transient: false,
    });
  }

  return checked.value;
});

export const saveProfilePhoto = Effect.fn("students.saveProfilePhoto")(
  function* saveProfilePhoto(input: {
    actor: Actor;
    bytes: Uint8Array;
    declaredType: string;
    fileName: string;
    sizeBytes: number;
    storageKey: string;
  }) {
    yield* authorizeStudent({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;
    const maxBytes = yield* repository.readImageMaxBytes;

    const checked = validateProfilePhotoCandidate({
      bytes: input.bytes,
      declaredType: input.declaredType,
      fileName: input.fileName,
      maxBytes,
      sizeBytes: input.sizeBytes,
    });

    if (checked.value === null) {
      return yield* new ProfileValidationError({
        fieldErrors: checked.fieldErrors,
        photoMaxBytes: maxBytes,
        transient: false,
      });
    }

    if (!storedFileKey.test(input.storageKey)) {
      return yield* new ProfileValidationError({
        fieldErrors: { photo: "upload_key_invalid" },
        transient: false,
      });
    }

    return yield* inStudentTransaction(
      "could_not_save_the_profile_photo",
      Effect.gen(function* saveProfilePhotoTransaction() {
        const outcome = yield* repository.saveProfilePhoto({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          fileName: checked.value.fileName,
          mimeType: checked.value.mimeType,
          sizeBytes: checked.value.sizeBytes,
          storageKey: input.storageKey,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_the_profile_photo"
        );

        return {
          fileName: outcome.fileName,
          fileSlug: outcome.fileSlug,
          previousFileName: outcome.previousFileName,
        };
      })
    );
  }
);

export const removeProfilePhoto = Effect.fn("students.removeProfilePhoto")(
  function* removeProfilePhoto(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;

    return yield* inStudentTransaction(
      "could_not_remove_the_profile_photo",
      Effect.gen(function* removeProfilePhotoTransaction() {
        const outcome = yield* repository.removeProfilePhoto(
          input.actor.userId
        );

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_remove_the_profile_photo"
        );

        return {
          hadPhoto: outcome.hadPhoto,
          previousFileName: outcome.previousFileName,
        };
      })
    );
  }
);

export const openProfilePhoto = Effect.fn("students.openProfilePhoto")(
  function* openProfilePhoto(input: { actor: Actor; fileSlug: string }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;

    const grant = yield* repository.openProfilePhoto({
      actorId: input.actor.userId,
      fileSlug: input.fileSlug,
    });

    if (grant === null) {
      return yield* studentNotFoundError("the_photo_is_not_available");
    }

    return grant;
  }
);
