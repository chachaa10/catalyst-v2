import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import {
  firstFieldErrorMessage,
  ProfileValidationError,
  validateProfilePhotoCandidate,
} from "@core/modules/students/domain/profile";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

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
  yield* authorize({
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
      code: "VALIDATION",
      fieldErrors: checked.fieldErrors,
      message: firstFieldErrorMessage(
        checked.fieldErrors,
        "Choose a valid profile photo."
      ),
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
    yield* authorize({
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
        code: "VALIDATION",
        fieldErrors: checked.fieldErrors,
        message: firstFieldErrorMessage(
          checked.fieldErrors,
          "Choose a valid profile photo."
        ),
      });
    }

    if (!storedFileKey.test(input.storageKey)) {
      return yield* new ProfileValidationError({
        code: "VALIDATION",
        fieldErrors: { photo: "The upload does not hold a valid file key." },
        message: "The upload does not hold a valid file key.",
      });
    }

    return yield* repository.saveProfilePhoto({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      fileName: checked.value.fileName,
      mimeType: checked.value.mimeType,
      sizeBytes: checked.value.sizeBytes,
      storageKey: input.storageKey,
    });
  }
);

export const removeProfilePhoto = Effect.fn("students.removeProfilePhoto")(
  function* removeProfilePhoto(input: {
    actor: Actor;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const repository = yield* StudentsRepository;

    return yield* repository.removeProfilePhoto(input.actor.userId);
  }
);

export const openProfilePhoto = Effect.fn("students.openProfilePhoto")(
  function* openProfilePhoto(input: {
    actor: Actor;
    fileSlug: string;
  }) {
    yield* authorize({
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
      return yield* notFoundError("The photo is not available.");
    }

    return grant;
  }
);
