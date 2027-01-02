import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  finishOnboardingFromForm,
  normalizeOnboardingStep,
  readOnboardingPage,
  requestOnboardingCorrectionFromForm,
  saveOnboardingPersonalFromForm,
  saveOnboardingPreferencesFromForm,
} from "#lib/server/student/onboarding/onboarding.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const step = normalizeOnboardingStep(url.searchParams.get("step"));

  const resolveDeferred = async () => ({
    onboarding: await readOnboardingPage({ actor }),
  });

  const deferred = resolveDeferred();

  return { deferred, step };
}) satisfies PageServerLoad;

export const actions = {
  finish: async ({ cookies, locals }) => {
    const actor = await requireStudent(locals);
    const outcome = await finishOnboardingFromForm({ actor });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.text, {
      title: outcome.value.title,
      tone: "success",
    });

    return redirect(303, "/student");
  },
  requestCorrection: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await requestOnboardingCorrectionFromForm({
      actor,
      formData,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  savePersonal: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await saveOnboardingPersonalFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/student/onboarding?step=preferences");
  },
  savePreferences: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await saveOnboardingPreferencesFromForm({
      actor,
      formData,
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/student/onboarding?step=review");
  },
} satisfies Actions;
