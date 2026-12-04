import {
  closePostingSchema,
  postingFormSchema,
} from "@catalyst-v2/core/internships/contract";
import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { manilaDateToIso } from "#lib/ojt/manila.js";
import { postingFormValuesOf } from "#lib/ojt/posting-form.js";
import {
  closeOwnPosting,
  getOwnPosting,
  publishOwnPosting,
  reopenOwnPosting,
  saveOwnPosting,
} from "#lib/server/ojt/marketplace.server.js";
import {
  employerActor,
  guardCompany,
  invalid,
  outcome,
  parseValues,
} from "@/routes/(employer)/employer/employer-action.server.js";
import { readPostings } from "@/routes/(employer)/employer/employer-reads.server.js";
import { employerScopeOf } from "@/routes/(employer)/employer/employer-scope.js";

import type { Actions, PageServerLoad } from "./$types";
import { closePostingDraftSchema } from "./schemas.js";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  return {
    ...(await readPostings(actor, search)),
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;

const failed = (message: string, values?: Record<string, string>) =>
  fail(400, { error: message, values });

const field = (body: FormData, name: string) => {
  const value = z.string().safeParse(body.get(name));

  return value.success ? value.data : "";
};

const postingFailureSchema = z.object({ message: z.string() });

const failureMessage = (
  result: { ok: boolean; failure?: unknown },
  fallback: string
) => {
  const parsed = postingFailureSchema.safeParse(result.failure);

  return parsed.success ? parsed.data.message : fallback;
};

const postingFromForm = (body: FormData) => {
  const startsAt = manilaDateToIso(field(body, "startsAt"));
  const endsAt = manilaDateToIso(field(body, "endsAt"));

  const applicationDeadline = manilaDateToIso(
    field(body, "applicationDeadline")
  );

  if (startsAt === null || endsAt === null || applicationDeadline === null) {
    return {
      message: "Enter the start date, the end date, and the deadline.",
      ok: false as const,
    };
  }

  const conditions = field(body, "conditions").trim();

  return {
    ok: true as const,
    value: {
      applicationDeadline,
      conditions: conditions.length > 0 ? conditions : null,
      description: field(body, "description"),
      endsAt,
      location: field(body, "location"),
      programId: field(body, "programId"),
      slots: Number(field(body, "slots") || "1"),
      startsAt,
      title: field(body, "title"),
      workMode: field(body, "workMode") || "onsite",
    },
  };
};

export const actions = {
  close: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = {
      postingId: field(body, "postingId"),
      reason: field(body, "reason"),
    };

    const parsed = parseValues(closePostingDraftSchema, values);

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const core = closePostingSchema.safeParse(parsed.values);

    if (!core.success) {
      return invalid("State the reason in 5 characters or more.", values, {
        reason: ["Write a reason with 5 characters or more."],
      });
    }

    const current = await getOwnPosting({
      actor,
      postingId: core.data.postingId,
    });

    if (
      current.ok &&
      current.value.status === "closed" &&
      current.value.closeReason === core.data.reason
    ) {
      return outcome(false, { message: "The posting is already closed." });
    }

    const result = await closeOwnPosting({
      actor,
      postingId: core.data.postingId,
      reason: core.data.reason,
    });

    if (!result.ok) {
      const raw: unknown = result.failure;

      const parsedFailure = postingFailureSchema.safeParse(raw);

      const message = parsedFailure.success
        ? parsedFailure.data.message
        : "The posting was not closed. Try again.";

      return failed(message, values);
    }

    return outcome(true, {
      data: result.value,
      message: "The posting is closed. No new application arrives.",
    });
  },
  create: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = { ...postingFormValuesOf(body) };
    const posted = postingFromForm(body);

    if (!posted.ok) {
      return invalid(posted.message, values);
    }

    const parsed = postingFormSchema.safeParse(posted.value);

    if (!parsed.success) {
      return invalid(
        parsed.error.issues[0]?.message ?? "Check the posting fields.",
        values,
        z.flattenError(parsed.error).fieldErrors
      );
    }

    const result = await saveOwnPosting({
      actor,
      fields: parsed.data,
      postingId: null,
    });

    if (!result.ok) {
      return failed(
        failureMessage(result, "The posting was not closed. Try again."),
        values
      );
    }

    return redirect(303, `/employer/postings/${result.value.postingId}`);
  },
  publish: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const postingId = field(body, "postingId");
    const current = await getOwnPosting({ actor, postingId });

    if (current.ok && current.value.status === "published") {
      return outcome(false, { message: "The posting is already published." });
    }

    const result = await publishOwnPosting({ actor, postingId });

    if (!result.ok) {
      return failed(
        failureMessage(result, "The posting was not published. Try again.")
      );
    }

    return outcome(true, {
      data: result.value,
      message: "The posting is published. Students see it in their program.",
    });
  },
  reopen: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const postingId = field(body, "postingId");
    const current = await getOwnPosting({ actor, postingId });

    if (current.ok && current.value.status === "published") {
      return outcome(false, { message: "The posting is already open." });
    }

    const result = await reopenOwnPosting({ actor, postingId });

    if (!result.ok) {
      return failed(result.failure.message);
    }

    return outcome(true, {
      data: result.value,
      message: "The posting is open again. Check the deadline.",
    });
  },
} satisfies Actions;
