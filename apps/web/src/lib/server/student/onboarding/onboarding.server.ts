import {
  completeStudentOnboarding,
  onboardingSteps,
} from "@catalyst-v2/core/students";
import type { Actor, OnboardingStep } from "@catalyst-v2/core/students";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  actionFailure,
  readProfilePage,
  saveCorrectionFromForm,
  savePersonalFromForm,
  saveSkillsFromForm,
} from "../account/profile.server.ts";
import type {
  ActionSuccess,
  BridgeOutcome,
  ProfileReadResult,
} from "../account/profile.server.ts";

export const normalizeOnboardingStep = (
  value: string | null | undefined
): OnboardingStep => onboardingSteps.find((step) => step === value) ?? "school";

export const readOnboardingPage = async (input: {
  actor: Actor;
}): Promise<ProfileReadResult> => await readProfilePage(input);

export const saveOnboardingPersonalFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}): Promise<BridgeOutcome<ActionSuccess>> =>
  await savePersonalFromForm({
    actor: input.actor,
    formData: input.formData,
    includeBio: false,
    intent: "personal",
  });

export const saveOnboardingPreferencesFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}): Promise<BridgeOutcome<ActionSuccess>> =>
  await saveSkillsFromForm({
    actor: input.actor,
    formData: input.formData,
    intent: "preferences",
  });

export const requestOnboardingCorrectionFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}): Promise<BridgeOutcome<ActionSuccess>> =>
  await saveCorrectionFromForm({
    actor: input.actor,
    formData: input.formData,
    intent: "correction",
  });

export const finishOnboardingFromForm = async (input: {
  actor: Actor;
}): Promise<BridgeOutcome<{ text: string; title: string }>> => {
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

  const list =
    parts.length <= 1
      ? (parts[0] ?? "")
      : parts.length === 2
        ? `${parts[0]} and ${parts[1]}`
        : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;

  return {
    ok: true,
    value: {
      text: `Saved: ${list}.`,
      title: "Welcome to Catalyst",
    },
  };
};

export const onboardingErrorMessage = (cause: unknown) =>
  diagnose(cause).message;
