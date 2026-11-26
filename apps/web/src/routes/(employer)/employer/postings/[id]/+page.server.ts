import { postingFormSchema } from "@catalyst-v2/core/internships/contract";
import { fail } from "@sveltejs/kit";

import { manilaDateToIso, toManilaDateInput } from "#lib/ojt/manila.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  closeOwnPosting,
  getOwnPosting,
  listPrograms,
  ojtFailureStatus,
  publishOwnPosting,
  requireOjt,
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

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const posting = requireOjt(
    await getOwnPosting({ actor, postingId: params.id })
  );
  const programs = await listPrograms({ actor });

  return {
    canEdit: posting.applicationCount === 0 && posting.status !== "closed",
    posting,
    programLabel: programs.ok
      ? (programs.value.find((row) => row.id === posting.programId)?.name ?? "")
      : "",
    values: {
      applicationDeadline: toManilaDateInput(posting.applicationDeadline),
      conditions: posting.conditions ?? "",
      description: posting.description,
      endsAt: toManilaDateInput(posting.endsAt),
      location: posting.location,
      slots: posting.slots,
      startsAt: toManilaDateInput(posting.startsAt),
      title: posting.title,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  close: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const reason = String(body.get("reason") ?? "").trim();

    if (reason.length < 5) {
      return fail(400, {
        message: "State the reason in 5 characters or more.",
      });
    }

    const result = await closeOwnPosting({
      actor,
      postingId: params.id,
      reason,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The posting is closed. The reason stays on record." };
  },
  publish: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const result = await publishOwnPosting({ actor, postingId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      message: "The posting is published. Students see it in their program.",
    };
  },
  reopen: async ({ locals, params }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const result = await reopenOwnPosting({ actor, postingId: params.id });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The posting is open again." };
  },
  update: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const posted = readPosting(await request.formData());

    if (!posted.ok) {
      return fail(400, { message: posted.message });
    }

    const parsed = postingFormSchema.safeParse(posted.value);
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Check the posting fields.",
      });
    }

    const result = await saveOwnPosting({
      actor,
      fields: parsed.data,
      postingId: params.id,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { message: "The posting is saved." };
  },
} satisfies Actions;
