import { fail, redirect } from "@sveltejs/kit";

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

type ProfileSection = (typeof sections)[number];

const sectionOf = (value: string | null): ProfileSection =>
  sections.find((section) => section === value) ?? "overview";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const section = sectionOf(url.searchParams.get("section"));
  const profile = await readProfilePage({ actor });

  return { profile, section };
}) satisfies PageServerLoad;

export const actions = {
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
