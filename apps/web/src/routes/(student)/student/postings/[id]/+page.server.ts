import { fail, redirect } from "@sveltejs/kit";
import { z } from "zod";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  applyToPosting,
  getOpenPosting,
  listOpenPostings,
  listOwnApplications,
  ojtFailureStatus,
  requireOjt,
} from "#lib/server/ojt/marketplace.server.js";
import { getOwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";
import { studentFeedback } from "@/routes/(student)/student/feedback.js";

import type { Actions, PageServerLoad } from "./$types";

const isTextField = (value: unknown): value is string =>
  typeof value === "string";

const applyFormSchema = z.object({
  search: z.string().trim().max(120),
  consent: z.literal(
    "on",
    "Record the consent to share your resume and endorsement letter with this company."
  ),
});

export const load = (async ({ parent, params, url }) => {
  const { actor } = await parent();
  const search = (url.searchParams.get("search") ?? "").trim();

  const posting = requireOjt(
    await getOpenPosting({ actor, postingId: params.id })
  );

  const [applications, student, openPostings] = await Promise.all([
    listOwnApplications({ actor, search: "" }),
    getOwnStudentFacts({ actor }),
    listOpenPostings({ actor, scope: "all", search: "" }),
  ]);

  const mine = applications.ok
    ? applications.value.find((row) => row.postingId === posting.id)
    : undefined;

  return {
    applicationsOk: applications.ok,
    myApplication: mine ?? null,
    myApplicationId: mine?.applicationId ?? null,
    openPostings: openPostings.ok
      ? openPostings.value.map((row) => ({
          companyName: row.companyName,
          id: row.id,
          programCode: row.programCode,
          title: row.title,
        }))
      : [],
    posting,
    search,
    student,
  };
}) satisfies PageServerLoad;

export const actions = {
  apply: async ({ locals, params, request, url }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const consent = body.get("consent");
    const search = body.get("search") ?? url.searchParams.get("search") ?? "";

    const parsed = applyFormSchema.safeParse({
      consent: isTextField(consent) ? consent : "",
      search: isTextField(search) ? search : "",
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

    if (!resume.ok || resume.file === undefined) {
      return fail(400, {
        field: "resume",
        message: `Resume: ${resume.message}`,
      });
    }

    const endorsement = await readPdfFrom(body, "endorsement");

    if (!endorsement.ok || endorsement.file === undefined) {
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

    return redirect(
      303,
      `/student/applications/${result.value.applicationId}?${query}`
    );
  },
} satisfies Actions;
