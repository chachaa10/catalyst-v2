import { checkStoredFileAccess } from "@catalyst-v2/core/documents";
import { getActor } from "@catalyst-v2/core/identity";
import { isVerificationEvidence } from "@catalyst-v2/core/verification";
import { error } from "@sveltejs/kit";
import { Result } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { authorizeFileDownload } from "#lib/server/file-download-access.server.ts";
import type { FileDownloadGrant } from "#lib/server/file-download-token.server.ts";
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

const authorizeGrant = async (
  grant: FileDownloadGrant,
  session: App.Locals["session"]
) => {
  const access = await authorizeFileDownload({
    grant,
    loadActor: async (userId) => {
      const loaded = await runServerEffect(getActor({ userId }));

      return loaded.ok
        ? { ok: true as const, value: loaded.value }
        : { error: loaded.error, ok: false as const };
    },
    session,
  });

  if (access === "unavailable") {
    error(503, "The file is not available.");
  }

  if (access === "not_found") {
    error(404, "The file is not available.");
  }
};

const requireCurrentRecordAccess = async (grant: FileDownloadGrant) => {
  if (grant.userId === undefined) {
    return;
  }

  const actor = await runServerEffect(getActor({ userId: grant.userId }));

  if (!actor.ok) {
    error(503, "The file is not available.");
  }

  if (actor.value === null) {
    error(404, "The file is not available.");
  }

  const allowed = await runServerEffect(
    checkStoredFileAccess({
      actor: actor.value,
      storageKey: grant.key,
    })
  );

  if (!allowed.ok) {
    error(503, "The file is not available.");
  }

  if (allowed.value === false) {
    error(404, "The file is not available.");
  }
};

const requireAllowedKind = async (grant: FileDownloadGrant) => {
  if (grant.role !== "auditor" && grant.userId !== undefined) {
    return;
  }

  const evidence = await runServerEffect(isVerificationEvidence(grant.key));

  if (!evidence.ok || evidence.value) {
    error(404, "The file is not available.");
  }
};

const respondWithFile = async (
  token: string,
  includeBody: boolean,
  session: App.Locals["session"]
) => {
  const verified = verifyFileDownloadGrant(token, ENV.BETTER_AUTH_SECRET);

  if (Result.isFailure(verified)) {
    error(404, "The file is not available.");
  }

  const grant = verified.success;

  await authorizeGrant(grant, session);
  await requireCurrentRecordAccess(grant);
  await requireAllowedKind(grant);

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

export const GET: RequestHandler = async ({ locals, params }) =>
  await respondWithFile(params.token, true, locals.session);

export const HEAD: RequestHandler = async ({ locals, params }) =>
  await respondWithFile(params.token, false, locals.session);
