import { error } from "@sveltejs/kit";
import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readTemplateFile } from "#lib/server/ojt/student.server.js";

import type { RequestHandler } from "./$types";

const grantSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    value: z.object({ fileName: z.string(), storageKey: z.string() }),
  }),
  z.object({
    failure: z.object({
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
    }),
    ok: z.literal(false),
  }),
]);

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "student");

  const parsed = grantSchema.safeParse(
    await readTemplateFile({ actor, kind: params.kind })
  );

  if (!parsed.success) {
    error(500, "The template file is unavailable.");
  }

  const grant = parsed.data;

  if (!grant.ok) {
    error(ojtFailureStatus(grant.failure), grant.failure.message);
  }

  return await privateDownload(grant.value);
};
