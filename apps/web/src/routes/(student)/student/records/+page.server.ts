import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnRecords,
  ojtFailureStatus,
  submitNarrativeReport,
} from "#lib/server/ojt/gateway.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** STU-WF-004. Only the adviser acceptance completes OJT. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return { records: await getOwnRecords({ actor }) };
}) satisfies PageServerLoad;

export const actions = {
  upload: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    if (body.get("acknowledged") !== "on") {
      return fail(400, {
        message:
          "Confirm that the report holds the initial documents, Ledger, signed WARs, and signed PEF.",
      });
    }

    const upload = await readPdfFrom(body, "file");
    if (!upload.ok) {
      return fail(400, { message: upload.message });
    }

    const result = await submitNarrativeReport({ actor, file: upload.file });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice: `Received ${upload.file.fileName}. Next: your adviser decides. A receipt is not an acceptance. OJT ends only when the adviser accepts.`,
    };
  },
} satisfies Actions;
