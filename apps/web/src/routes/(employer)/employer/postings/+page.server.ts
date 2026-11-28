import { postingFormSchema } from "@catalyst-v2/core/internships/contract";
import { fail, redirect } from "@sveltejs/kit";

import { manilaDateToIso, todayManilaDate } from "#lib/ojt/manila.js";
import { postingFormValuesOf } from "#lib/ojt/posting-form.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  closeOwnPosting,
  listOwnPostings,
  listPrograms,
  ojtFailureStatus,
  publishOwnPosting,
  reopenOwnPosting,
  saveOwnPosting,
} from "#lib/server/ojt/marketplace.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** The form fields that a posting write reads. */
const readPosting = (body: FormData) => {
  const startsAt = manilaDateToIso(String(body.get("startsAt") ?? ""));
  const endsAt = manilaDateToIso(String(body.get("endsAt") ?? ""));
  const applicationDeadline = manilaDateToIso(
    String(body.get("applicationDeadline") ?? "")
  );

  if (!startsAt || !endsAt || !applicationDeadline) {
    return {
      message: "Enter the start date, the end date, and the deadline.",
      ok: false as const,
    };
  }

  const conditions = String(body.get("conditions") ?? "").trim();

  return {
    ok: true as const,
    value: {
      applicationDeadline,
      conditions: conditions.length > 0 ? conditions : null,
      description: String(body.get("description") ?? ""),
      endsAt,
      location: String(body.get("location") ?? ""),
      programId: String(body.get("programId") ?? ""),
      slots: Number(body.get("slots") ?? "1"),
      startsAt,
      title: String(body.get("title") ?? ""),
      workMode: String(body.get("workMode") ?? "onsite"),
    },
  };
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  const [postings, programs] = await Promise.all([
    listOwnPostings({ actor, search }),
    listPrograms({ actor }),
  ]);

  return {
    postings,
    programs,
    search,
    today: todayManilaDate(),
  };
}) satisfies PageServerLoad;

export const actions = {
  close: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const postingId = String(body.get("postingId") ?? "");
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await closeOwnPosting({ actor, postingId, reason });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The posting is closed. No new application arrives." };
  },
  create: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    // A failed send keeps the draft fields, so the employer retypes nothing.
    const values = postingFormValuesOf(body);
    const posted = readPosting(body);

    if (!posted.ok) {
      return fail(400, { message: posted.message, values });
    }

    const parsed = postingFormSchema.safeParse(posted.value);
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Check the posting fields.",
        values,
      });
    }

    const result = await saveOwnPosting({
      actor,
      fields: parsed.data,
      postingId: null,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
        values,
      });
    }

    redirect(303, `/employer/postings/${result.value.postingId}`);
  },
  publish: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const postingId = String(body.get("postingId") ?? "");

    const result = await publishOwnPosting({ actor, postingId });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message: "The posting is published. Students see it in their program.",
    };
  },
  reopen: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const postingId = String(body.get("postingId") ?? "");

    const result = await reopenOwnPosting({ actor, postingId });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The posting is open again. Check the deadline." };
  },
} satisfies Actions;
