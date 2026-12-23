import {
  completeStudentOnboarding,
  onboardingSteps,
} from "@catalyst-v2/core/students";
import type { Actor } from "@catalyst-v2/core/students";

import type { ProfileSavedData } from "#lib/features/student/account/profile/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  readProfilePage,
  saveCorrectionFromForm,
  savePersonalFromForm,
  saveSkillsFromForm,
} from "#lib/server/student/account/profile.server.ts";
import type {
  BridgeFailure,
  BridgeOutcome,
} from "#lib/server/student/account/profile.server.ts";

const formValue = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

const onboardingFieldErrorCopy = new Map<string, string>([
  ["enter_phone_number", "Enter your phone number."],
  ["enter_valid_birthday", "Enter a valid birthday in YYYY-MM-DD format."],
  [
    "enter_valid_phone_number",
    "Enter a valid phone number. Use 7 to 15 digits.",
  ],
  ["enter_gender", "Enter your gender."],
  ["keep_address_short", "Keep the address to 400 characters or fewer."],
  ["keep_gender_short", "Keep the gender to 50 characters or fewer."],
  ["keep_postal_code_short", "Keep the postal code to 10 characters or fewer."],
]);

const humanizeOnboardingFailure = (outcome: BridgeFailure) => {
  const { fieldErrors } = outcome.failure;

  if (fieldErrors === undefined) {
    return outcome;
  }

  const mapped = Object.fromEntries(
    Object.entries(fieldErrors).map(([field, value]) => [
      field,
      onboardingFieldErrorCopy.get(value) ?? value,
    ])
  );

  const [first] = Object.values(mapped);

  return {
    ...outcome,
    failure: {
      ...outcome.failure,
      error: first ?? outcome.failure.error,
      fieldErrors: mapped,
    },
  };
};

export const normalizeOnboardingStep = (value: string | null | undefined) =>
  onboardingSteps.find((step) => step === value) ?? "school";

export const readOnboardingPage = async (input: { actor: Actor }) =>
  await readProfilePage(input);

export const saveOnboardingPersonalFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const current = await readProfilePage({ actor: input.actor });

  if (current.kind === "ready") {
    const fieldErrors: Record<string, string> = {};

    if (
      (current.value.birthday ?? null) === null &&
      formValue(input.formData, "birthday").trim() === ""
    ) {
      fieldErrors["birthday"] = "Enter your birthday.";
    }

    if (
      (current.value.gender ?? "").trim() === "" &&
      formValue(input.formData, "gender").trim() === ""
    ) {
      fieldErrors["gender"] = "Enter your gender.";
    }

    const [first] = Object.values(fieldErrors);

    if (first !== undefined) {
      return {
        failure: {
          error: first,
          fieldErrors,
          intent: "personal",
        },
        ok: false,
        status: 400,
      } satisfies BridgeFailure;
    }
  }

  const outcome = await savePersonalFromForm({
    actor: input.actor,
    formData: input.formData,
    includeBio: false,
    intent: "personal",
  });

  return outcome.ok ? outcome : humanizeOnboardingFailure(outcome);
};

export const saveOnboardingPreferencesFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) =>
  await saveSkillsFromForm({
    actor: input.actor,
    formData: input.formData,
    intent: "preferences",
  });

export const requestOnboardingCorrectionFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) =>
  await saveCorrectionFromForm({
    actor: input.actor,
    formData: input.formData,
    intent: "correction",
  });

export const finishOnboardingFromForm = async (input: { actor: Actor }) => {
  const result = await runServerEffect(
    completeStudentOnboarding({ actor: input.actor })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    return {
      failure: {
        error: failure.message,
        fieldErrors: failure.fieldErrors,
        intent: "finish",
      },
      ok: false,
      status: failure.status ?? 400,
    } satisfies BridgeFailure;
  }

  const summary = result.value;
  const parts = ["phone number"];

  if (summary.address !== null) {
    parts.push("address");
  }

  if (summary.postalCode !== null) {
    parts.push("postal code");
  }

  if (summary.skillCount > 0) {
    parts.push(
      `${summary.skillCount} ${summary.skillCount === 1 ? "skill" : "skills"}`
    );
  }

  if (summary.preferredLocations !== null) {
    parts.push("preferred locations");
  }

  if (summary.hasPhoto) {
    parts.push("profile photo");
  }

  if (summary.hasResume) {
    parts.push("current résumé");
  }

  let list = parts[0] ?? "";

  if (parts.length === 2) {
    list = `${parts[0]} and ${parts[1]}`;
  } else if (parts.length > 2) {
    list = `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
  }

  return {
    ok: true,
    value: {
      text: `Saved: ${list}.`,
      title: "Welcome to Catalyst",
    },
  } satisfies BridgeOutcome<ProfileSavedData>;
};

export const onboardingErrorMessage = (cause: unknown) =>
  diagnose(cause).message;
