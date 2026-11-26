import { fail, redirect } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  closeOwnPosting,
  listOwnPostings,
  ojtFailureStatus,
  publishOwnPosting,
  reopenOwnPosting,
  saveOwnPosting,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** EMP-WF-002. A posting needs a verified company and an approved representative. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { postings: await listOwnPostings({ actor }) };
}) satisfies PageServerLoad;

interface PostingFields {
  applicationDeadline: string;
  conditions: string;
  description: string;
  endsAt: string;
  location: string;
  slots: number;
  startsAt: string;
  title: string;
  workMode: "hybrid" | "onsite" | "remote";
}

type PostingRead =
  | { readonly message: string; readonly ok: false }
  | { readonly ok: true; readonly value: PostingFields };

/** Read and check the posting fields before the server call. */
const readPosting = (body: FormData): PostingRead => {
  const title = String(body.get("title") ?? "").trim();
  const description = String(body.get("description") ?? "").trim();
  const location = String(body.get("location") ?? "").trim();
  const startsAt = String(body.get("startsAt") ?? "");
  const endsAt = String(body.get("endsAt") ?? "");
  const applicationDeadline = String(body.get("applicationDeadline") ?? "");
  const slots = Math.trunc(Number(body.get("slots") ?? "1"));
  const rawMode = String(body.get("workMode") ?? "onsite");

  if (title.length < 3 || description.length < 20 || location.length < 2) {
    return {
      message: "Complete the title, the description, and the place.",
      ok: false,
    };
  }

  if (!Number.isFinite(slots) || slots < 1) {
    return { message: "Enter at least one slot.", ok: false };
  }

  if (
    startsAt.length === 0 ||
    endsAt.length === 0 ||
    applicationDeadline.length === 0
  ) {
    return {
      message: "Add the start date, the end date, and the deadline.",
      ok: false,
    };
  }

  return {
    ok: true,
    value: {
      applicationDeadline,
      conditions: String(body.get("conditions") ?? "").trim(),
      description,
      endsAt,
      location,
      slots,
      startsAt,
      title,
      workMode:
        rawMode === "remote" || rawMode === "hybrid" ? rawMode : "onsite",
    },
  };
};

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

    return { notice: "The posting is closed. No new application arrives." };
  },
  create: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const posting = readPosting(body);

    if (!posting.ok) {
      return fail(400, { message: posting.message });
    }

    const result = await saveOwnPosting({
      actor,
      ...posting.value,
      postingId: null,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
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
      notice: "The posting is published. Students see it in their program.",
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

    return { notice: "The posting is open again. Check the deadline." };
  },
} satisfies Actions;
