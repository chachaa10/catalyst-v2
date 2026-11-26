import { fail, redirect } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  applyToPosting,
  getOpenPosting,
  listOwnApplications,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/marketplace.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/**
 * The posting, and the own application to it when one exists.
 * The apply form sends the resume and the adviser-signed endorsement letter.
 */
export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const posting = requireOjt(
    await getOpenPosting({ actor, postingId: params.id })
  );
  const applications = await listOwnApplications({ actor, search: "" });

  const mine = applications.ok
    ? applications.value.find((row) => row.postingId === posting.id)
    : undefined;

  return {
    myApplicationId: mine?.applicationId ?? null,
    posting,
  };
}) satisfies PageServerLoad;

export const actions = {
  apply: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    const resume = await readPdfFrom(body, "resume");
    if (!resume.ok) {
      return fail(400, {
        field: "resume",
        message: `Resume: ${resume.message}`,
      });
    }

    const endorsement = await readPdfFrom(body, "endorsement");
    if (!endorsement.ok) {
      return fail(400, {
        field: "endorsement",
        message: `Endorsement letter: ${endorsement.message}`,
      });
    }

    if (body.get("consent") !== "on") {
      return fail(400, {
        field: "consent",
        message:
          "Record the consent to share your resume and endorsement letter with this company.",
      });
    }

    const result = await applyToPosting({
      actor,
      consent: true,
      endorsement: endorsement.file,
      postingId: params.id,
      resume: resume.file,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        field: "",
        message: result.failure.message,
      });
    }

    redirect(303, `/student/applications/${result.value.applicationId}`);
  },
} satisfies Actions;
