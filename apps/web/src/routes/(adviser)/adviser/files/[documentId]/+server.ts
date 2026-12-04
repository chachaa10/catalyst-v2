import { error } from "@sveltejs/kit";
import { z } from "zod";

import { readAdviserFile } from "#lib/server/ojt/adviser.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

import type { RequestHandler } from "./$types";

const failureSchema = z.object({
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

const failureOf = (result: { ok: boolean }) => {
  const parsed = failureSchema.safeParse(
    "failure" in result ? result.failure : undefined
  );

  return parsed.success
    ? parsed.data
    : ({
        code: "INTERNAL",
        message: "The file is not available.",
      } satisfies z.infer<typeof failureSchema>);
};

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await adviserActor(locals);

  const grant = await readAdviserFile({ actor, documentId: params.documentId });

  if (!grant.ok) {
    const failure = failureOf(grant);

    error(ojtFailureStatus(failure), failure.message);
  }

  return await privateDownload(grant.value);
};
