import { fail, redirect } from "@sveltejs/kit";

import { saveDisplayNameFromForm } from "#lib/features/users/account/settings.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  removePhotoFromForm,
  readProfilePage,
  saveCorrectionFromForm,
  savePersonalFromForm,
  saveSkillsFromForm,
  uploadPhotoFromForm,
} from "#lib/server/student/account/profile.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const sections = ["overview", "personal", "skills"] as const;

const sectionOf = (value: string | null) =>
  sections.find((section) => section === value) ?? "overview";

export const load = (async ({ parent, url }) => {
  const { account, actor } = await parent();
  const section = sectionOf(url.searchParams.get("section"));

  const resolveDeferred = async () => ({
    profile: await readProfilePage({ actor }),
  });

  const deferred = resolveDeferred();

  return { account, deferred, section };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ locals, request }) => {
    await requireStudent(locals);

    const outcome = await saveDisplayNameFromForm({
      formData: await request.formData(),
      headers: request.headers,
    });

    if (!outcome.ok) {
      return fail(outcome.status, {
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { saved: outcome.value };
  },
  removePhoto: async ({ cookies, locals }) => {
    const actor = await requireStudent(locals);
    const outcome = await removePhotoFromForm({ actor });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.text, {
      title: outcome.value.title,
      tone: "success",
    });

    return redirect(303, "/student/profile?section=personal");
  },
  requestCorrection: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await saveCorrectionFromForm({
      actor,
      formData,
      intent: "correction",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  savePersonal: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await savePersonalFromForm({
      actor,
      formData,
      includeBio: true,
      intent: "personal",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  saveSkills: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await saveSkillsFromForm({
      actor,
      formData,
      intent: "skills",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  uploadPhoto: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();

    const outcome = await uploadPhotoFromForm({
      actor,
      formData,
      intent: "photo",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
} satisfies Actions;
