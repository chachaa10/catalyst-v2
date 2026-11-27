import { fail, redirect } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  applyToPosting,
  getOpenPosting,
  listOwnApplications,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/marketplace.server.js";
import { getOwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/**
 * The posting, and the own application to it when one exists.
 * The apply form sends the resume and the adviser-signed endorsement letter.
 * The search term travels with the page, so the back link keeps the list view.
 */
export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  const posting = requireOjt(
    await getOpenPosting({ actor, postingId: params.id })
  );
  const [applications, student] = await Promise.all([
    listOwnApplications({ actor, search: "" }),
    getOwnStudentFacts({ actor }),
  ]);

  const mine = applications.ok
    ? applications.value.find((row) => row.postingId === posting.id)
    : undefined;

  return {
    applicationsOk: applications.ok,
    myApplication: mine ?? null,
    myApplicationId: mine?.applicationId ?? null,
    posting,
    search,
    student,
  };
}) satisfies PageServerLoad;

export const actions = {
  apply: async ({ locals, params, request, url }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const search = String(
      body.get("search") ?? url.searchParams.get("search") ?? ""
    ).trim();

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

    const query = new URLSearchParams({ receipt: "1" });
    if (search.length > 0) {
      query.set("search", search);
    }
    redirect(
      303,
      `/student/applications/${result.value.applicationId}?${query}`
    );
  },
} satisfies Actions;
