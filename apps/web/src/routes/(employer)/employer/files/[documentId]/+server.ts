import { error } from "@sveltejs/kit";
import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import { readEmployerFile } from "#lib/server/ojt/employer.server.js";
import type { PrivateFileGrantView } from "#lib/server/ojt/employer.server.js";
import { privateDownload } from "#lib/server/ojt/private-download.server.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";

import type { RequestHandler } from "./$types";

const grantSchema = z.discriminatedUnion("ok", [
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
  z.object({
    ok: z.literal(true),
    value: z.object({
      fileName: z.string(),
      storageKey: z.string(),
    }),
  }),
]) satisfies z.ZodType<OjtResult<PrivateFileGrantView>>;

export const GET: RequestHandler = async ({ locals, params }) => {
  const actor = await actorForRequest(locals.session, "employer");

  const grant = grantSchema.parse(
    await readEmployerFile({
      actor,
      documentId: params.documentId,
    })
  );

  if (!grant.ok) {
    const { failure } = grant;

    error(ojtFailureStatus(failure), failure.message);
  }

  return await privateDownload(grant.value);
};
