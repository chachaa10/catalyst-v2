import { randomUUID } from "node:crypto";

import {
  checkEvidence,
  evidenceLimit,
  detectFileType,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  pefActionSchema,
  pefRatingSchema,
  openPefScan,
  readPef,
  recordPef,
} from "@catalyst-v2/core/ojt-records";
import { validationError } from "@catalyst-v2/core/shared/errors";
import { error, fail } from "@sveltejs/kit";
import { Effect, Option, Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { readStoredFile } from "#lib/server/file-storage.server.ts";
import { removeStoredFileOnFailure } from "#lib/server/storage-cleanup.server.ts";

export const loadPefPage = async (
  actor: Actor,
  placementId: string,
  historyPage: number
) => {
  const result = await runServerEffect(
    readPef({ actor, placementId, historyPage })
  );

  if (!result.ok) {
    const detail = diagnose(result.error);
    error(detail.status ?? 500, detail.message);
  }

  return {
    report: result.value,
    adviser: actor.role === "adviser",
    placementId,
  };
};

const record = Effect.fn("web.recordPef")(function* record(
  actor: Actor,
  placementId: string,
  form: FormData
) {
  const fields = Object.fromEntries(form);
  const parsed = Schema.decodeUnknownOption(pefActionSchema)(fields);

  if (Option.isNone(parsed)) {
    return yield* validationError("Refresh the evaluation and try again.");
  }

  const { version, kind } = parsed.value;
  const scope = { actor, placementId, version };

  if (kind === "sign") {
    yield* recordPef({ ...scope, command: { kind } });

    return "Marked the paper PEF as signed. The Student can now submit the company evaluation.";
  }

  if (kind === "return") {
    const feedback = Schema.decodeUnknownOption(
      Schema.String.check(Schema.isMinLength(5), Schema.isMaxLength(2000))
    )(form.get("feedback"));

    if (Option.isNone(feedback)) {
      return yield* validationError(
        "Provide 5 to 2,000 characters of feedback."
      );
    }

    yield* recordPef({ ...scope, command: { kind, feedback: feedback.value } });

    return "Returned the evaluation for a replacement scan.";
  }

  if (kind === "score") {
    const rating = Schema.decodeUnknownOption(pefRatingSchema)(fields);

    if (Option.isNone(rating)) {
      return yield* validationError(
        "Confirm the signed company rating and enter a whole number from 0 to 100."
      );
    }

    const saved = yield* recordPef({
      ...scope,
      command: { kind, score: rating.value.score, signed: true },
    });

    return saved.previousScore === null
      ? `Recorded ${saved.score} out of 100.`
      : `Changed the PEF score from ${saved.previousScore} to ${saved.score} out of 100.`;
  }

  const file = form.get("scan");
  const limit = yield* evidenceLimit("other");

  if (
    !(file instanceof File) ||
    !file.size ||
    file.size > limit * 1024 * 1024
  ) {
    return yield* validationError(`Choose a PDF up to ${limit} MB.`);
  }

  const bytes = new Uint8Array(
    yield* Effect.tryPromise({
      try: async () => await file.arrayBuffer(),
      catch: () => validationError("Choose the file again."),
    })
  );

  if (detectFileType(bytes) !== "application/pdf") {
    return yield* validationError("Choose a valid PDF scan.");
  }

  const state = yield* readPef(scope);

  if (
    !state.eligible ||
    state.closed ||
    state.version !== version ||
    !state.canUpload
  ) {
    return yield* validationError(
      "Refresh the evaluation before submitting a scan."
    );
  }

  yield* checkEvidence({
    actor,
    placementId,
    type: "other",
    sizeBytes: file.size,
  });
  const storageKey = `pef/${randomUUID()}`;
  yield* uploadStoredFile({
    bytes,
    key: storageKey,
    contentType: "application/pdf",
  });
  yield* removeStoredFileOnFailure(
    storageKey,
    recordPef({ ...scope, command: { kind, storageKey, sizeBytes: file.size } })
  );

  return "Submitted your evaluated PEF to your Adviser for review.";
});

export const changePef = async (
  actor: Actor,
  placementId: string,
  request: Request
) => {
  const form = await request.formData();
  const result = await runServerEffect(record(actor, placementId, form));

  if (result.ok) {
    return { message: result.value };
  }

  const detail = diagnose(result.error);

  const kind = Schema.decodeUnknownOption(pefActionSchema)(
    Object.fromEntries(form)
  );

  const fields = new Map([
    ["upload", "scan"],
    ["return", "feedback"],
    ["score", "score"],
  ]);

  const field =
    fields.get(Option.isSome(kind) ? kind.value.kind : "") ?? "version";

  return fail(detail.status ?? 500, {
    error: detail.message,
    fieldErrors: detail.status === 400 ? { [field]: detail.message } : {},
  });
};

export const downloadPef = async (
  actor: Actor,
  placementId: string,
  scanId: string
) => {
  const result = await runServerEffect(
    openPefScan({ actor, placementId, scanId }).pipe(
      Effect.flatMap(readStoredFile)
    )
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if ((failure.status ?? 500) >= 500) {
      error(500, "The download failed. Please try again.");
    }

    error(404, "The scan is unavailable.");
  }

  if (!result.value) {
    error(404, "The scan is unavailable.");
  }

  return new Response(result.value.body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="evaluation.pdf"',
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
};
