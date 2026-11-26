import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnClearance,
  getOwnPlacement,
  ojtFailureStatus,
  submitClearance,
} from "#lib/server/ojt/gateway.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** STU-WF-003. The adviser alone clears the student to start. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [clearance, placement] = await Promise.all([
    getOwnClearance({ actor }),
    getOwnPlacement({ actor }),
  ]);

  return { clearance, placement };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    const acceptance = await readPdfFrom(body, "companyAcceptance");
    if (!acceptance.ok) {
      return fail(400, {
        message: `Company acceptance form: ${acceptance.message}`,
      });
    }

    const memorandum = await readPdfFrom(body, "memorandum");
    if (!memorandum.ok) {
      return fail(400, { message: `MOA: ${memorandum.message}` });
    }

    const statement = await readPdfFrom(body, "statementOfCoResponsibility");
    if (!statement.ok) {
      return fail(400, { message: `SCR: ${statement.message}` });
    }

    const outsideName = String(body.get("outsideCompanyName") ?? "").trim();
    const outsideAddress = String(
      body.get("outsideCompanyAddress") ?? ""
    ).trim();

    const result = await submitClearance({
      actor,
      companyAcceptance: acceptance.file,
      memorandum: memorandum.file,
      outsideCompanyAddress: outsideAddress.length > 0 ? outsideAddress : null,
      outsideCompanyName: outsideName.length > 0 ? outsideName : null,
      statementOfCoResponsibility: statement.file,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The folder is with your adviser. You can start only after the adviser clears it.",
    };
  },
} satisfies Actions;
