import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnCompany,
  saveOwnCompany,
  uploadRegistrationEvidence,
  uploadRepresentativeEvidence,
} from "#lib/server/ojt/employer.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** EMP-WF-001. The Company Auditor decides both checks. The Admin repeats neither. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { company: await getOwnCompany({ actor }) };
}) satisfies PageServerLoad;

export const actions = {
  evidence: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const upload = await readPdfFrom(body, "file");

    if (!upload.ok) {
      return fail(400, { message: `Registration evidence: ${upload.message}` });
    }

    const result = await uploadRegistrationEvidence({
      actor,
      file: upload.file,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The evidence is with the Company Auditor. Recruitment opens when the company and your access both pass.",
    };
  },
  representative: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const upload = await readPdfFrom(body, "file");

    if (!upload.ok) {
      return fail(400, {
        message: `Authority evidence: ${upload.message}`,
      });
    }

    const result = await uploadRepresentativeEvidence({
      actor,
      file: upload.file,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The authority evidence is with the Company Auditor. It is a second, separate check.",
    };
  },
  save: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const name = String(body.get("name") ?? "").trim();
    const address = String(body.get("address") ?? "").trim();
    const contactEmail = String(body.get("contactEmail") ?? "").trim();

    if (name.length < 2 || address.length < 4) {
      return fail(400, { message: "Add the company name and the address." });
    }

    const result = await saveOwnCompany({
      actor,
      address,
      contactEmail,
      name,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return { notice: "The company record is saved." };
  },
} satisfies Actions;
