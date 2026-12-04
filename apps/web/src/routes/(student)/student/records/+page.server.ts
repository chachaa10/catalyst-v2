import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnRecords,
  ojtFailureStatus,
  submitNarrativeReport,
} from "#lib/server/ojt/gateway.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

const uploadFailureSchema = z.object({ message: z.string() });

const ojtFailureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const hasFile = <T>(result: {
  ok: boolean;
  file?: T;
}): result is { ok: true; file: T } =>
  result.ok && "file" in result && result.file !== undefined;

const isFailedResult = <T>(result: {
  ok: boolean;
  failure?: T;
}): result is { ok: false; failure: T } =>
  !result.ok && "failure" in result && result.failure !== undefined;

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  return {
    records: await getOwnRecords({ actor }),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
}) satisfies PageServerLoad;

export const actions = {
  upload: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    if (body.get("assignment") !== actor.assignmentId) {
      error(403, "The active role changed. Reopen OJT records.");
    }

    if (body.get("acknowledged") !== "on") {
      return fail(400, {
        error:
          "Confirm that the report holds the initial documents, Ledger, signed WARs, and signed PEF.",
      });
    }

    const upload = await readPdfFrom(body, "file");

    if (!hasFile(upload)) {
      const failure = uploadFailureSchema.safeParse(upload);

      return fail(400, {
        error: failure.success ? failure.data.message : "Choose one PDF file.",
      });
    }

    const result = await submitNarrativeReport({ actor, file: upload.file });

    if (isFailedResult(result)) {
      const failure = ojtFailureSchema.safeParse(result.failure);

      if (failure.success) {
        return fail(ojtFailureStatus(failure.data), {
          error: failure.data.message,
        });
      }

      return fail(500, { error: "The request failed. Try again." });
    }

    return {
      notice: `Received ${upload.file.fileName}. Next: your adviser decides. A receipt is not an acceptance. OJT ends only when the adviser accepts.`,
    };
  },
} satisfies Actions;
