import {
  completeStudentOnboarding,
  onboardingSteps,
} from "@catalyst-v2/core/students";
import type { Actor } from "@catalyst-v2/core/students";

import type { ProfileSavedData } from "#lib/features/student/account/profile/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  actionFailure,
  readProfilePage,
  saveCorrectionFromForm,
  savePersonalFromForm,
  saveSkillsFromForm,
} from "#lib/server/student/account/profile.server.ts";
import type { BridgeOutcome } from "#lib/server/student/account/profile.server.ts";

export const normalizeOnboardingStep = (value: string | null | undefined) =>
  onboardingSteps.find((step) => step === value) ?? "school";

export const readOnboardingPage = async (input: { actor: Actor }) =>
  await readProfilePage(input);

export const saveOnboardingPersonalFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) =>
  await savePersonalFromForm({
    actor: input.actor,
    formData: input.formData,
    includeBio: false,
    intent: "personal",
  });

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
    return actionFailure(result.error, "finish");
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
