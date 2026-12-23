import {
  FileStorage,
  openPrivateFile,
  readDocumentLibrary,
  recordLibraryUpload,
  validateLibraryUpload,
} from "@catalyst-v2/core/documents";
import type {
  Actor,
  LibraryKind,
  LibraryWorkspaceView,
} from "@catalyst-v2/core/documents";
import { error } from "@sveltejs/kit";
import { Effect } from "effect";

import type {
  DocumentActionData,
  DocumentChangeData,
  DocumentSavedData,
} from "#lib/features/student/account/documents/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { deleteStoredFile } from "#lib/server/storage-cleanup.server.ts";

import { newStorageKey, storeBytes } from "./profile.server.ts";

export type LibraryReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: LibraryWorkspaceView };

export interface DocumentSuccess {
  intent: string;
  saved: DocumentSavedData;
}

export interface DocumentBridgeFailure {
  failure: DocumentActionData;
  ok: false;
  status: number;
}

export type DocumentOutcome<Value> =
  | { ok: true; value: Value }
  | DocumentBridgeFailure;

const downloadSeconds = 300;

const fileFailure = (
  cause: unknown,
  intent: string,
  field: string,
  labels?: Record<string, string>
) => {
  const failure = diagnose(cause, labels);

  const fieldErrors = {
    ...(failure.fieldErrors ?? { field: failure.message }),
    [field]: failure.message,
  };

  const status =
    failure.status !== undefined &&
    failure.status >= 400 &&
    failure.status < 600
      ? failure.status
      : 400;

  return {
    failure: {
      error: failure.message,
      fieldErrors,
      intent,
    },
    ok: false,
    status,
  } satisfies DocumentBridgeFailure;
};

const savedForUpload = (
  file: { fileName: string },
  kind: LibraryKind,
  replacedFileName: string | null
) => {
  const changes: DocumentChangeData[] =
    kind === "resume"
      ? [
          {
            after: file.fileName,
            before: replacedFileName,
            label: "Current résumé",
          },
        ]
      : [
          {
            after: file.fileName,
            before: null,
            label: "Supporting document",
          },
        ];

  if (kind === "supporting") {
    return {
      changes,
      text: `Uploaded ${file.fileName} to your supporting documents.`,
      title: "Supporting document uploaded",
    } satisfies DocumentSavedData;
  }

  if (replacedFileName === null) {
    return {
      changes,
      text: `Uploaded ${file.fileName} as your current résumé.`,
      title: "Résumé uploaded",
    } satisfies DocumentSavedData;
  }

  return {
    changes,
    text: `Replaced ${replacedFileName} with ${file.fileName}. The earlier version stays in your library.`,
    title: "Résumé replaced",
  } satisfies DocumentSavedData;
};

export const readLibraryPage = async (input: { actor: Actor }) => {
  const result = await runServerEffect(readDocumentLibrary(input));

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies LibraryReadResult;
  }

  return { kind: "ready", value: result.value } satisfies LibraryReadResult;
};

export const uploadLibraryFromForm = async (input: {
  actor: Actor;
  field: "resume" | "supporting";
  formData: FormData;
  intent: string;
  kind: LibraryKind;
}) => {
  const value = input.formData.get(input.field);

  const missingMessage =
    input.kind === "resume"
      ? "Choose a PDF file."
      : "Choose a PDF, JPG, or PNG file.";

  if (!(value instanceof File) || value.name.length === 0) {
    return {
      failure: {
        error: missingMessage,
        fieldErrors: { [input.field]: missingMessage },
        intent: input.intent,
      },
      ok: false,
      status: 400,
    } satisfies DocumentBridgeFailure;
  }

  if (value.size === 0) {
    return {
      failure: {
        error: "The file is empty.",
        fieldErrors: { [input.field]: "The file is empty." },
        intent: input.intent,
      },
      ok: false,
      status: 400,
    } satisfies DocumentBridgeFailure;
  }

  const bytes = new Uint8Array(await value.arrayBuffer());

  const validated = await runServerEffect(
    validateLibraryUpload({
      actor: input.actor,
      bytes,
      declaredType: value.type,
      fileName: value.name,
      kind: input.kind,
      sizeBytes: value.size,
    })
  );

  if (!validated.ok) {
    return fileFailure(validated.error, input.intent, input.field, {
      [input.field]: input.kind === "resume" ? "résumé" : "supporting document",
    });
  }

  const storageKey = newStorageKey();

  const stored = await storeBytes(
    storageKey,
    bytes,
    validated.value.declaredType
  );

  if (!stored.ok) {
    return fileFailure(stored.error, input.intent, input.field, {
      [input.field]: input.kind === "resume" ? "résumé" : "supporting document",
    });
  }

  const recorded = await runServerEffect(
    recordLibraryUpload({
      actor: input.actor,
      bytes,
      declaredType: validated.value.declaredType,
      fileName: validated.value.fileName,
      kind: input.kind,
      sizeBytes: validated.value.sizeBytes,
      storageKey,
    })
  );

  if (!recorded.ok) {
    await runServerEffect(deleteStoredFile(storageKey));

    return fileFailure(recorded.error, input.intent, input.field);
  }

  return {
    ok: true,
    value: {
      intent: input.intent,
      saved: savedForUpload(
        recorded.value.file,
        input.kind,
        recorded.value.replacedResume?.fileName ?? null
      ),
    },
  } satisfies DocumentOutcome<DocumentSuccess>;
};

export const openLibraryFile = async (input: {
  actor: Actor;
  fileId: string;
}) => {
  const result = await runServerEffect(
    openPrivateFile({ actor: input.actor, documentId: input.fileId })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    return {
      ok: false as const,
      message: failure.message,
      status: failure.status ?? 404,
    };
  }

  return { ok: true as const, value: result.value };
};

export const inlinePrivatePreview = async (document: {
  contentType: string;
  fileName: string;
  storageKey: string;
}) => {
  const result = await runServerEffect(
    Effect.gen(function* preparePrivatePreview() {
      const storage = yield* FileStorage;

      return yield* storage.downloadLink({
        contentType: document.contentType,
        expiresInSeconds: downloadSeconds,
        fileName: document.fileName,
        inline: true,
        key: document.storageKey,
      });
    })
  );

  if (!result.ok) {
    error(503, "Could not prepare the document preview.");
  }

  return new Response(null, {
    headers: {
      "Cache-Control": "private, no-store",
      Location: result.value,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
    status: 303,
  });
};
