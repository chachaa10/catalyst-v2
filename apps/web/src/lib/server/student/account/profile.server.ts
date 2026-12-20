import { randomUUID } from "node:crypto";

import {
  openProfilePhoto,
  profileCorrectionSchema,
  profilePersonalSchema,
  profileProtectedFields,
  profileSkillsSchema,
  readStudentProfile,
  removeProfilePhoto,
  saveProfilePhoto,
  saveStudentPersonal,
  saveStudentSkills,
  validateProfilePhotoUpload,
} from "@catalyst-v2/core/students";
import { FileStorage } from "@catalyst-v2/core/documents";
import type { Actor, StudentProfileView } from "@catalyst-v2/core/students";
import { createAccountCorrection } from "@catalyst-v2/core/requests";
import { databaseError } from "@catalyst-v2/core/shared/errors";
import { Effect, Schema } from "effect";

import type {
  ProfileActionData,
  ProfileChangeData,
  ProfileSavedData,
} from "#lib/features/student/account/profile/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type ProfileReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: StudentProfileView };

export interface ActionSuccess {
  intent: string;
  saved: ProfileSavedData;
}

export interface BridgeFailure {
  failure: ProfileActionData;
  ok: false;
  status: number;
}

export type BridgeOutcome<Value> = { ok: true; value: Value } | BridgeFailure;

export const formText = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const formTexts = (formData: FormData, name: string) =>
  formData
    .getAll(name)
    .flatMap((value) => (value instanceof File ? [] : [value]));

const fieldErrorsFrom = (cause: unknown): Record<string, string> => {
  if (
    typeof cause !== "object" ||
    cause === null ||
    !("fieldErrors" in cause)
  ) {
    return {};
  }

  const candidate = cause.fieldErrors;

  if (
    typeof candidate !== "object" ||
    candidate === null ||
    Array.isArray(candidate)
  ) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(candidate).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
};

export const actionFailure = (
  cause: unknown,
  intent: string,
  labels?: Record<string, string>
): BridgeFailure => {
  const failure = diagnose(cause, labels);

  const fieldErrors = {
    ...failure.fieldErrors,
    ...fieldErrorsFrom(cause),
  };

  const status =
    failure.status !== undefined &&
    failure.status >= 400 &&
    failure.status < 600
      ? failure.status
      : 400;

  const payload: ProfileActionData = {
    error: failure.message,
    intent,
  };

  if (Object.keys(fieldErrors).length > 0) {
    payload.fieldErrors = fieldErrors;
  }

  return { failure: payload, ok: false, status };
};

export const protectedFieldAttempt = (formData: FormData) =>
  profileProtectedFields.some((field) => formData.has(field));

export const protectedFieldFailure = (intent: string): BridgeFailure => ({
  failure: {
    error:
      "Protected fields cannot be edited here. Send a correction request to Admin to change them.",
    intent,
  },
  ok: false,
  status: 400,
});

const labelList = (labels: readonly string[]) => {
  if (labels.length <= 1) {
    return labels[0] ?? "";
  }

  if (labels.length === 2) {
    return `${labels[0]} and ${labels[1]}`;
  }

  return `${labels.slice(0, -1).join(", ")}, and ${labels.at(-1)}`;
};

const personalSaved = (changes: readonly ProfileChangeData[]) =>
  changes.length === 0
    ? {
        text: "No personal information changed.",
        title: "No changes",
      }
    : {
        changes,
        text: `Updated ${labelList(
          changes.map((change) => change.label.toLowerCase())
        )}.`,
        title: "Personal information updated",
      };

const skillsText = (result: {
  added: readonly string[];
  changes: readonly ProfileChangeData[];
  removed: readonly string[];
}) => {
  const parts: string[] = [];

  if (result.added.length > 0) {
    parts.push(`Added to your skills: ${result.added.join(", ")}.`);
  }

  if (result.removed.length > 0) {
    parts.push(`Removed from your skills: ${result.removed.join(", ")}.`);
  }

  const locationChanged = result.changes.some(
    (change) => change.label === "Preferred locations"
  );

  if (locationChanged) {
    parts.push("Preferred locations updated.");
  }

  return parts.join(" ");
};

const protectedLabels: Record<string, string> = {
  birthday: "Birthday",
  email: "Email",
  extensionName: "Extension name",
  gender: "Gender",
  givenName: "Given name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

const displayValue = (value: string | null | undefined) =>
  value === null || value === undefined || value.length === 0
    ? "Not set"
    : value;

export const newStorageKey = () =>
  `files/${new Date().toISOString().slice(0, 7).replace("-", "/")}/${randomUUID()}`;

export const storeBytes = async (
  storageKey: string,
  bytes: Uint8Array,
  contentType: string
) => {
  const stored = await runServerEffect(
    Effect.gen(function* storeProfileBytes() {
      const storage = yield* FileStorage;

      return yield* storage.upload({ bytes, contentType, key: storageKey });
    }).pipe(
      Effect.as(true),
      Effect.mapError(() =>
        databaseError("Could not store the uploaded file.")
      )
    )
  );

  return stored.ok;
};

export const readProfilePage = async (input: {
  actor: Actor;
}): Promise<ProfileReadResult> => {
  const result = await runServerEffect(readStudentProfile(input));

  if (!result.ok) {
    return { kind: "error", message: diagnose(result.error).message };
  }

  return { kind: "ready", value: result.value };
};

export const savePersonalFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  includeBio: boolean;
  intent: string;
}): Promise<BridgeOutcome<ActionSuccess>> => {
  if (protectedFieldAttempt(input.formData)) {
    return protectedFieldFailure(input.intent);
  }

  const raw = {
    address: formText(input.formData, "address"),
    bio: input.includeBio ? formText(input.formData, "bio") : "",
    phoneNumber: formText(input.formData, "phoneNumber"),
    postalCode: formText(input.formData, "postalCode"),
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(profilePersonalSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return actionFailure(decoded.error, input.intent, {
      address: "address",
      bio: "bio",
      phoneNumber: "phone number",
      postalCode: "postal code",
    });
  }

  const result = await runServerEffect(
    saveStudentPersonal({
      actor: input.actor,
      address: decoded.value.address,
      bio: input.includeBio ? decoded.value.bio : undefined,
      phoneNumber: decoded.value.phoneNumber,
      postalCode: decoded.value.postalCode,
    })
  );

  if (!result.ok) {
    return actionFailure(result.error, input.intent, {
      address: "address",
      bio: "bio",
      phoneNumber: "phone number",
      postalCode: "postal code",
    });
  }

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: personalSaved(result.value.changes),
    },
  };
};

export const saveSkillsFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  intent: string;
}): Promise<BridgeOutcome<ActionSuccess>> => {
  const raw = {
    preferredLocations: formText(input.formData, "preferredLocations"),
    skills: formTexts(input.formData, "skills"),
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(profileSkillsSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return actionFailure(decoded.error, input.intent, {
      preferredLocations: "preferred locations",
      skills: "skills",
    });
  }

  const result = await runServerEffect(
    saveStudentSkills({
      actor: input.actor,
      preferredLocations: decoded.value.preferredLocations,
      skills: decoded.value.skills,
    })
  );

  if (!result.ok) {
    return actionFailure(result.error, input.intent, {
      preferredLocations: "preferred locations",
      skills: "skills",
    });
  }

  const { added, changes, preferredLocations, removed, selectedCount } =
    result.value;

  const locationChanged = changes.some(
    (change) => change.label === "Preferred locations"
  );

  if (changes.length === 0) {
    return {
      ok: true,
      value: {
        intent: input.intent,
        saved: {
          text: "No changes to skills or preferences.",
          title: "No changes",
        },
      },
    };
  }

  const text = skillsText({ added, changes, removed });

  const fallbackText =
    preferredLocations === null
      ? "Preferred locations cleared."
      : "Preferred locations updated.";

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: {
        changes,
        text: text.length > 0 ? text : fallbackText,
        title:
          added.length > 0 || removed.length > 0
            ? "Skills updated"
            : "Preferred locations updated",
      },
    },
  };
};

export const saveCorrectionFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  intent: string;
}): Promise<BridgeOutcome<ActionSuccess>> => {
  const raw = {
    birthday: formText(input.formData, "birthday"),
    email: formText(input.formData, "email"),
    extensionName: formText(input.formData, "extensionName"),
    gender: formText(input.formData, "gender"),
    givenName: formText(input.formData, "givenName"),
    middleName: formText(input.formData, "middleName"),
    reason: formText(input.formData, "reason"),
    studentId: formText(input.formData, "studentId"),
    surname: formText(input.formData, "surname"),
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(profileCorrectionSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return actionFailure(decoded.error, input.intent, {
      birthday: "birthday",
      email: "email address",
      extensionName: "extension name",
      gender: "gender",
      givenName: "given name",
      middleName: "middle name",
      reason: "reason",
      studentId: "student ID",
      surname: "surname",
    });
  }

  const result = await runServerEffect(
    createAccountCorrection({
      actor: input.actor,
      draft: decoded.value,
    })
  );

  if (!result.ok) {
    return actionFailure(result.error, input.intent, {
      birthday: "birthday",
      email: "email address",
      extensionName: "extension name",
      gender: "gender",
      givenName: "given name",
      middleName: "middle name",
      reason: "reason",
      studentId: "student ID",
      surname: "surname",
    });
  }

  const row = result.value;

  const changes: ProfileChangeData[] = Object.entries(row.proposedChanges).map(
    ([key, value]) => ({
      after: displayValue(value),
      before: displayValue(
        row.previousValues === null ? null : (row.previousValues[key] ?? null)
      ),
      label: protectedLabels[key] ?? key,
    })
  );

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: {
        changes,
        text: "Correction request sent to Admin. Current values stay in effect while Admin reviews the request.",
        title: "Correction request sent",
      },
    },
  };
};

export const uploadPhotoFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  intent: string;
}): Promise<BridgeOutcome<ActionSuccess>> => {
  const value = input.formData.get("photo");

  if (!(value instanceof File) || value.name.length === 0) {
    return {
      failure: {
        error: "Choose a JPEG or PNG image.",
        fieldErrors: { photo: "Choose a JPEG or PNG image." },
        intent: input.intent,
      },
      ok: false,
      status: 400,
    };
  }

  if (value.size === 0) {
    return {
      failure: {
        error: "The file is empty.",
        fieldErrors: { photo: "The file is empty." },
        intent: input.intent,
      },
      ok: false,
      status: 400,
    };
  }

  const bytes = new Uint8Array(await value.arrayBuffer());

  const validated = await runServerEffect(
    validateProfilePhotoUpload({
      actor: input.actor,
      bytes,
      declaredType: value.type,
      fileName: value.name,
      sizeBytes: value.size,
    })
  );

  if (!validated.ok) {
    return actionFailure(validated.error, input.intent, { photo: "photo" });
  }

  const storageKey = newStorageKey();
  const stored = await storeBytes(storageKey, bytes, validated.value.mimeType);

  if (!stored) {
    return {
      failure: {
        error: "We could not store the profile photo. Try again.",
        intent: input.intent,
      },
      ok: false,
      status: 503,
    };
  }

  const saved = await runServerEffect(
    saveProfilePhoto({
      actor: input.actor,
      bytes,
      declaredType: validated.value.mimeType,
      fileName: validated.value.fileName,
      sizeBytes: validated.value.sizeBytes,
      storageKey,
    })
  );

  if (!saved.ok) {
    return actionFailure(saved.error, input.intent, { photo: "photo" });
  }

  const replaced = saved.value.previousFileName;

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: {
        changes: [
          {
            after: saved.value.fileName,
            before: replaced,
            label: "Profile photo",
          },
        ],
        text:
          replaced === null
            ? `Uploaded ${saved.value.fileName} as your profile photo.`
            : `Replaced ${replaced} with ${saved.value.fileName}.`,
        title:
          replaced === null
            ? "Profile photo uploaded"
            : "Profile photo replaced",
      },
    },
  };
};

export const removePhotoFromForm = async (input: {
  actor: Actor;
}): Promise<BridgeOutcome<{ text: string; title: string }>> => {
  const result = await runServerEffect(removeProfilePhoto(input));

  if (!result.ok) {
    return actionFailure(result.error, "removePhoto");
  }

  if (!result.value.hadPhoto) {
    return {
      failure: {
        error: "No profile photo is set.",
        intent: "removePhoto",
      },
      ok: false,
      status: 400,
    };
  }

  const previous = result.value.previousFileName;

  return {
    ok: true,
    value: {
      text:
        previous === null
          ? "Removed your profile photo."
          : `Removed ${previous} from your profile.`,
      title: "Profile photo removed",
    },
  };
};

export const openPhotoFile = async (input: {
  actor: Actor;
  fileSlug: string;
}) => {
  const result = await runServerEffect(
    openProfilePhoto({ actor: input.actor, fileSlug: input.fileSlug })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    return {
      ok: false as const,
      message: failure.message,
      status: failure.status ?? 404,
    };
  }

  return { ok: true as const, value: result.value };
};
