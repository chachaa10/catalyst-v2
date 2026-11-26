import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnCompany,
  ojtFailureStatus,
  requestCompanyMembership,
  saveOwnCompany,
  uploadRegistrationEvidence,
} from "#lib/server/ojt/gateway.server.js";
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
  join: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "employer");
    const body = await request.formData();
    const companyName = String(body.get("companyName") ?? "").trim();

    if (companyName.length < 2) {
      return fail(400, { message: "Enter the existing company name." });
    }

    const result = await requestCompanyMembership({ actor, companyName });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: "The request to join the company is with the Company Auditor.",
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
