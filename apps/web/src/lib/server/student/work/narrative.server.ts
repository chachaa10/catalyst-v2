import { randomUUID } from "node:crypto";

import {
  checkEvidence,
  detectFileType,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  listNarrativeDocuments,
  readNarrativeWorkspace,
  authorizeNarrativeDraft,
  saveNarrativeDraft,
  submitNarrativeReport,
  submitNarrativeSchema,
  narrativeLimitMb,
} from "@catalyst-v2/core/ojt-records";
import { readStudentPlacement } from "@catalyst-v2/core/placements";
import { validationError } from "@catalyst-v2/core/shared/errors";
import { DateTime, Effect, Schema } from "effect";

import { removeStoredFileOnFailure } from "#lib/server/storage-cleanup.server.ts";

export const narrativePage = Effect.fn("web.narrativePage")(
  function* narrativePage(actor: Actor, historyPage: number) {
    const placement = yield* readStudentPlacement({ actor });

    const workspace = yield* readNarrativeWorkspace({
      historyPage,
      actor,
      placementId: placement.id,
    });

    const supportingDocuments = yield* listNarrativeDocuments({
      actor,
      placementSlug: placement.id,
    });

    return { workspace, supportingDocuments, placementSlug: placement.id };
  }
);

export const storeNarrativePdf = Effect.fn("web.storeNarrativePdf")(
  function* storeNarrativePdf(
    actor: Actor,
    placementId: string,
    fileName: string,
    bytes: Uint8Array
  ) {
    if (detectFileType(bytes) !== "application/pdf") {
      return yield* validationError("Choose a valid PDF file.");
    }

    yield* authorizeNarrativeDraft({ actor, placementId });
    const workspace = yield* readNarrativeWorkspace({ actor, placementId });

    if (!workspace.editable) {
      return yield* validationError("This Narrative cannot be edited.");
    }

    yield* checkEvidence({
      actor,
      placementId,
      type: "narrative_report",
      sizeBytes: bytes.byteLength,
    });

    const prefix = (yield* DateTime.nowAsDate)
      .toISOString()
      .slice(0, 7)
      .replace("-", "/");

    const storageKey = `files/${prefix}/${randomUUID()}`;
    yield* uploadStoredFile({
      key: storageKey,
      bytes,
      contentType: "application/pdf",
    });

    return yield* removeStoredFileOnFailure(
      storageKey,
      saveNarrativeDraft({
        actor,
        placementId,
        fileName,
        sizeBytes: bytes.byteLength,
        storageKey,
      })
    );
  }
);

export const saveNarrative = Effect.fn("web.saveNarrative")(
  function* saveNarrative(actor: Actor, form: FormData) {
    const placement = yield* readStudentPlacement({ actor });
    const file = form.get("file");
    const limit = yield* narrativeLimitMb;

    if (
      !(file instanceof File) ||
      file.type !== "application/pdf" ||
      file.size > limit * 1024 * 1024 ||
      !file.size
    ) {
      return yield* validationError(
        `Choose a Narrative PDF up to ${limit} MB.`
      );
    }

    const bytes = new Uint8Array(
      yield* Effect.tryPromise({
        try: async () => await file.arrayBuffer(),
        catch: () => validationError("Choose the Narrative PDF again."),
      })
    );

    return yield* storeNarrativePdf(actor, placement.id, file.name, bytes);
  }
);

export const sendNarrative = Effect.fn("web.sendNarrative")(
  function* sendNarrative(actor: Actor, form: FormData) {
    const placement = yield* readStudentPlacement({ actor });

    const input = yield* Schema.decodeUnknownEffect(submitNarrativeSchema)({
      placementId: placement.id,
      documentId: form.get("documentId"),
    });

    return yield* submitNarrativeReport({ actor, ...input });
  }
);
