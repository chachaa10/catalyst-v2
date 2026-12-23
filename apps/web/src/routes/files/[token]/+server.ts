import { error } from "@sveltejs/kit";
import { Result } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { verifyFileDownloadGrant } from "#lib/server/file-download-token.server.ts";
import { readStoredFile } from "#lib/server/file-storage.server.ts";
import { ENV } from "@/env.server";

import type { RequestHandler } from "./$types";

const unsafeFileNameChar = /[!'()*]/gu;

const encodeFileName = (fileName: string) =>
  encodeURIComponent(fileName).replaceAll(
    unsafeFileNameChar,
    (character) =>
      `%${(character.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

const contentDisposition = (grant: { fileName: string; inline: boolean }) =>
  `${grant.inline ? "inline" : "attachment"}; filename="document"; filename*=UTF-8''${encodeFileName(grant.fileName)}`;

const respondWithFile = async (token: string, includeBody: boolean) => {
  const verified = verifyFileDownloadGrant(token, ENV.BETTER_AUTH_SECRET);

  if (Result.isFailure(verified)) {
    error(404, "The file is not available.");
  }

  const grant = verified.success;
  const stored = await runServerEffect(readStoredFile(grant.key));

  if (!stored.ok) {
    error(503, "The file is not available.");
  }

  if (stored.value === null) {
    error(404, "The file is not available.");
  }

  const object = stored.value;

  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Disposition": contentDisposition(grant),
    "Content-Length": String(object.size),
    "Content-Type": grant.contentType,
    ETag: object.httpEtag,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });

  return new Response(includeBody ? object.body : null, { headers });
};

export const GET: RequestHandler = async ({ params }) =>
  await respondWithFile(params.token, true);

export const HEAD: RequestHandler = async ({ params }) =>
  await respondWithFile(params.token, false);
