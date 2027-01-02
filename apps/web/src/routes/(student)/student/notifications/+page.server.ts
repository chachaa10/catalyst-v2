import { fail, redirect } from "@sveltejs/kit";

import { setStudentFlash } from "#lib/server/flash.server.ts";
import {
  markAllNoticesReadFromForm,
  markNoticeReadFromForm,
  openNoticeFromForm,
  readNoticesPage,
} from "#lib/server/student/communication/notifications.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const queryOf = (url: URL) => ({
  category: url.searchParams.get("category"),
  from: url.searchParams.get("from"),
  query: url.searchParams.get("q"),
  to: url.searchParams.get("to"),
  view: url.searchParams.get("view"),
});

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const noticeQuery = queryOf(url);

  const deferred = (async () => {
    const result = await readNoticesPage({
      actor,
      query: noticeQuery,
    });

    return { result };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  markAll: async ({ locals }) => {
    const actor = await requireStudent(locals);
    const outcome = await markAllNoticesReadFromForm({ actor });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
  open: async ({ cookies, locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await openNoticeFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    if (outcome.value.opened.href !== null) {
      setStudentFlash(cookies, outcome.value.opened.text, {
        title: outcome.value.opened.title,
        tone: "success",
      });

      return redirect(303, outcome.value.opened.href);
    }

    return outcome.value;
  },
  read: async ({ locals, request }) => {
    const actor = await requireStudent(locals);
    const formData = await request.formData();
    const outcome = await markNoticeReadFromForm({ actor, formData });

    if (!outcome.ok) {
      return fail(outcome.status, outcome.failure);
    }

    return outcome.value;
  },
} satisfies Actions;
