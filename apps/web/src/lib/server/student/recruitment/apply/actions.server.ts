import { randomUUID } from "node:crypto";

import {
  applySchema,
  applyToPosting,
  listStudentDocuments,
  recordStudentDocumentUpload,
  resumeMaxBytes,
  uploadApplyDocumentSchema,
} from "@catalyst-v2/core/applications";
import type { StudentDocumentRef } from "@catalyst-v2/core/applications";
import {
  FileStorage,
  checkUpload,
  detectFileType,
} from "@catalyst-v2/core/documents";
import { databaseError } from "@catalyst-v2/core/shared/errors";
import { fail, redirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { formatStudentDateTime } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { readFormFile } from "#lib/server/student/recruitment/shared/upload.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

const labels = {
  coverNote: "message",
  documentType: "Choose résumé or endorsement letter before uploading.",
  endorsementDocumentId: "endorsement letter",
  postingId: "internship",
  resumeDocumentId: "résumé",
  sharingAcknowledged: "sharing acknowledgment",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value;
};

type ActionInput = Pick<
  RequestEvent,
  "cookies" | "locals" | "request" | "params"
>;

const decodeWith = async <A, E>(schema: Schema.Codec<A, E>, candidate: E) => {
  const result = await runServerEffect(
    Schema.decodeEffect(schema, { errors: "all" })(candidate)
  );

  if (!result.ok) {
    const failure = diagnose(result.error, labels);

    return {
      ok: false as const,
      response: fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        values: candidate,
      }),
    };
  }

  return { ok: true as const, value: result.value };
};

const failureResponse = <Values>(cause: unknown, values: Values) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    values,
  });
};

const pathSeparator = /[/\\]/u;
const unsafeFileName = /[\p{Cc}\p{Cf}]/gu;

const safeUploadFileName = (value: string) => {
  const name = value
    .split(pathSeparator)
    .at(-1)
    ?.replaceAll(unsafeFileName, "")
    .trim()
    .slice(0, 200);

  return name === undefined || name.length === 0 ? null : name;
};

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

export const uploadApplyDocumentAction = async ({
  locals,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const documentCandidate = {
    documentType: formText(formData, "documentType"),
  };

  const documentDecoded = await decodeWith(
    uploadApplyDocumentSchema,
    documentCandidate
  );

  if (!documentDecoded.ok) {
    return documentDecoded.response;
  }

  const { documentType } = documentDecoded.value;

  const read = await readFormFile(formData, "file");

  if (!read.ok) {
    return fail(400, {
      error: read.message,
      fieldErrors: { file: read.message },
      values: { documentType },
    });
  }

  if (documentType === "resume" && read.file.sizeBytes > resumeMaxBytes) {
    const message = "The résumé is larger than 5 MB.";

    return fail(400, {
      error: message,
      fieldErrors: { file: message },
      values: { documentType },
    });
  }

  const declaredType = read.file.contentType.toLowerCase();

  const [uploadProblem] = checkUpload({
    declaredType,
    sizeBytes: read.file.sizeBytes,
    type: documentType,
  }).codes;

  if (uploadProblem !== undefined) {
    const message = uploadProblemMessageOf(uploadProblem);

    return fail(400, {
      error: message,
      fieldErrors: { file: message },
      values: { documentType },
    });
  }

  if (
    detectFileType(read.file.bytes) !== declaredType ||
    read.file.bytes.byteLength !== read.file.sizeBytes
  ) {
    const message = "The file bytes do not match the declared type or size.";

    return fail(400, {
      error: message,
      fieldErrors: { file: message },
      values: { documentType },
    });
  }

  const fileName = safeUploadFileName(read.file.fileName);

  if (fileName === null) {
    const message = "The upload does not hold a file name.";

    return fail(400, {
      error: message,
      fieldErrors: { file: message },
      values: { documentType },
    });
  }

  const storageKey = newFileKey();

  const stored = await runServerEffect(
    Effect.gen(function* storeApplyDocument() {
      const storage = yield* FileStorage;

      return yield* storage.upload({
        bytes: read.file.bytes,
        contentType: declaredType,
        key: storageKey,
      });
    }).pipe(
      Effect.mapError(() => databaseError("Could not store the uploaded file."))
    )
  );

  if (!stored.ok) {
    const failure = diagnose(stored.error);

    return fail(failure.status ?? 503, {
      error: failure.message,
      fieldErrors: { file: failure.message },
      values: { documentType },
    });
  }

  const uploaded = await runServerEffect(
    recordStudentDocumentUpload({
      actor,
      fileName,
      mimeType: declaredType,
      sizeBytes: read.file.sizeBytes,
      storageKey,
      type: documentType,
    })
  );

  if (!uploaded.ok) {
    const failure = diagnose(uploaded.error);

    return fail(failure.status ?? 400, {
      error: failure.message,
      fieldErrors: {
        ...failure.fieldErrors,
        file: failure.fieldErrors?.["file"] ?? failure.message,
      },
      values: { documentType },
    });
  }

  const library = await runServerEffect(listStudentDocuments({ actor }));

  const found = library.ok
    ? [...library.value.resumes, ...library.value.endorsements].find(
        (document) => document.id === uploaded.value.documentId
      )
    : undefined;

  const document: StudentDocumentRef = found ?? {
    fileName,
    id: uploaded.value.documentId,
    isProfileResume: false,
    sizeBytes: read.file.sizeBytes,
    type: documentType,
    uploadedAt: new Date().toISOString(),
  };

  return { document, uploadedType: documentType };
};

export const submitApplicationAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const postingId = params.posting ?? "";
  const consent = formText(formData, "consent") === "true";

  const sharingAcknowledged =
    formText(formData, "sharingAcknowledged") === "true";

  const candidate = {
    consent,
    coverNote: formText(formData, "coverNote"),
    endorsementDocumentId: formText(formData, "endorsementDocumentId"),
    postingId,
    resumeDocumentId: formText(formData, "resumeDocumentId"),
    sharingAcknowledged,
  };

  if (!consent) {
    const message = "Confirm the consent statement before submitting.";

    return fail(400, {
      error: message,
      fieldErrors: { consent: message },
      values: candidate,
    });
  }

  if (!sharingAcknowledged) {
    const message = "Confirm the sharing acknowledgment before submitting.";

    return fail(400, {
      error: message,
      fieldErrors: { sharingAcknowledged: message },
      values: candidate,
    });
  }

  const decoded = await decodeWith(applySchema, {
    ...candidate,
    consent: true,
    sharingAcknowledged: true,
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    applyToPosting({
      actor,
      consent: true,
      coverNote: decoded.value.coverNote ?? null,
      endorsementDocumentId: decoded.value.endorsementDocumentId,
      postingId,
      resumeDocumentId: decoded.value.resumeDocumentId,
      sharingAcknowledged: true,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  const row = result.value;

  setStudentFlash(
    cookies,
    `${row.companyName} — ${row.postingTitle}. Submitted ${formatStudentDateTime(row.submittedAt)}.`,
    {
      link: {
        href: `/student/applications/${row.applicationId}`,
        label: "View application",
      },
      title: "Application submitted",
      tone: "success",
    }
  );

  return redirect(303, `/student/applications/${row.applicationId}`);
};
