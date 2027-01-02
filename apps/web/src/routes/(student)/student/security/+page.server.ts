import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  changePasswordFromForm,
  readSecurityPage,
  revokeOtherSessionsFromForm,
  revokeSessionFromForm,
} from "#lib/server/security/account-security.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ locals }) => {
  const actor = await requireStudent(locals);
  const currentSessionToken = locals.session?.session.token ?? "";

  const resolveDeferred = async () => ({
    security: await readSecurityPage({ actor, currentSessionToken }),
  });

  const deferred = resolveDeferred();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  changePassword: async ({ locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await changePasswordFromForm({
      actor,
      formData: await request.formData(),
      headers: request.headers,
      intent: "changePassword",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  revokeOtherSessions: async ({ cookies, locals }) => {
    const actor = await requireStudent(locals);

    const outcome = await revokeOtherSessionsFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      intent: "revokeOthers",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/student/security");
  },
  revokeSession: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);

    const outcome = await revokeSessionFromForm({
      actor,
      currentSessionToken: locals.session?.session.token ?? "",
      formData: await request.formData(),
      intent: "revokeSession",
    });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    setStudentFlash(cookies, outcome.value.saved.text, {
      title: outcome.value.saved.title,
      tone: "success",
    });

    return redirect(303, "/student/security");
  },
} satisfies Actions;
