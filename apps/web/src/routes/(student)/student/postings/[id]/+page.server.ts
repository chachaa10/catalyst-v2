import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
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

import { studentFeedback } from "../../feedback.js";
import type { Actions, PageServerLoad } from "./$types";

const applyFormSchema = z.object({
  search: z.string().trim().max(120),
  consent: z.literal(
    "on",
    "Record the consent to share your resume and endorsement letter with this company."
  ),
});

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
    const parsed = applyFormSchema.safeParse({
      consent: String(body.get("consent") ?? ""),
      search: String(
        body.get("search") ?? url.searchParams.get("search") ?? ""
      ),
    });
    if (!parsed.success) {
      return fail(400, {
        field: "consent",
        message: withoutBracketHint(
          studentFeedback.submitApplication.failure.replace(
            "<reason>",
            parsed.error.issues[0]?.message ?? "Check the consent."
          )
        ),
      });
    }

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
        message: withoutBracketHint(
          studentFeedback.submitApplication.failure.replace(
            "<reason>",
            result.failure.message
          )
        ),
      });
    }

    const query = new URLSearchParams({ receipt: "1" });
    if (parsed.data.search.length > 0) {
      query.set("search", parsed.data.search);
    }
    redirect(
      303,
      `/student/applications/${result.value.applicationId}?${query}`
    );
  },
} satisfies Actions;
