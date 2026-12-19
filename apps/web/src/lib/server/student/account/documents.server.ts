import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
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
import { Data, Effect } from "effect";

import type {
  DocumentActionData,
  DocumentChangeData,
  DocumentSavedData,
} from "#lib/features/student/account/documents/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { ENV } from "@/env.server";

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

const bucket = "assets";
const downloadSeconds = 300;
const unsafeFileNameChar = /[!'()*]/gu;
let objectStore: S3Client | undefined;

class PreviewPreparationError extends Data.TaggedError(
  "PreviewPreparationError"
)<{ readonly cause: unknown }> {}

const storageClient = () => {
  objectStore ??= new S3Client({
    credentials: {
      accessKeyId: ENV.AWS_ACCESS_KEY_ID,
      secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY,
    },
    endpoint: ENV.AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    region: ENV.AWS_REGION,
  });

  return objectStore;
};

const inlineDisposition = (fileName: string) => {
  const encoded = encodeURIComponent(fileName).replaceAll(
    unsafeFileNameChar,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

  return `inline; filename="document"; filename*=UTF-8''${encoded}`;
};

const fileFailure = (
  cause: unknown,
  intent: string,
  field: string,
  labels?: Record<string, string>
): DocumentBridgeFailure => {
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
  };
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

export const readLibraryPage = async (input: {
  actor: Actor;
}): Promise<LibraryReadResult> => {
  const result = await runServerEffect(readDocumentLibrary(input));

  if (!result.ok) {
    return { kind: "error", message: diagnose(result.error).message };
  }

  return { kind: "ready", value: result.value };
};

export const uploadLibraryFromForm = async (input: {
  actor: Actor;
  field: "resume" | "supporting";
  formData: FormData;
  intent: string;
  kind: LibraryKind;
}): Promise<DocumentOutcome<DocumentSuccess>> => {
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
    };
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
    };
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

  if (!stored) {
    return {
      failure: {
        error: "We could not store the uploaded file. Try again.",
        intent: input.intent,
      },
      ok: false,
      status: 503,
    };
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
  };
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
    Effect.tryPromise({
      catch: (cause) => new PreviewPreparationError({ cause }),
      try: async () =>
        await getSignedUrl(
          storageClient(),
          new GetObjectCommand({
            Bucket: bucket,
            Key: document.storageKey,
            ResponseCacheControl: "private, no-store",
            ResponseContentDisposition: inlineDisposition(document.fileName),
            ResponseContentType: document.contentType,
          }),
          { expiresIn: downloadSeconds }
        ),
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
