import { fail, redirect } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  applyToPosting,
  getOpenPosting,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/gateway.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  return {
    posting: requireOjt(await getOpenPosting({ actor, postingId: params.id })),
  };
}) satisfies PageServerLoad;

export const actions = {
  apply: async ({ locals, params, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    if (body.get("consent") !== "on") {
      return fail(400, {
        message:
          "Share your resume and endorsement with this company before you apply.",
      });
    }

    const resume = await readPdfFrom(body, "resume");
    if (!resume.ok) {
      return fail(400, { message: `Resume: ${resume.message}` });
    }

    const endorsement = await readPdfFrom(body, "endorsement");
    if (!endorsement.ok) {
      return fail(400, {
        message: `Endorsement letter: ${endorsement.message}`,
      });
    }

    const result = await applyToPosting({
      actor,
      endorsement: endorsement.file,
      postingId: params.id,
      resume: resume.file,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    redirect(303, `/student/applications/${result.value.applicationId}`);
  },
} satisfies Actions;
