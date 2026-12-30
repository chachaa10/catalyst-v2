import { randomUUID } from "node:crypto";

import {
  applySchema,
  applyToPosting,
  discardApplicationDraftSchema,
  discardStudentApplicationDraft,
  listStudentDocuments,
  recordStudentDocumentUpload,
  resumeMaxBytes,
  saveApplicationDraftSchema,
  saveStudentApplicationDraft,
  uploadApplyDocumentSchema,
} from "@catalyst-v2/core/applications";
import type { StudentDocumentRef } from "@catalyst-v2/core/applications";
import {
  checkUpload,
  detectFileType,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import { fail, redirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Schema } from "effect";

import { formatStudentDateTime } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { deleteStoredFile } from "#lib/server/storage-cleanup.server.ts";
import { readFormFile } from "#lib/server/student/recruitment/shared/upload.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

const labels = {
  branchId: "workplace",
  coverNote: "message",
  documentType:
    "Choose a resume, endorsement letter or supporting document before uploading.",
  endorsementDocumentId: "endorsement letter",
  postingId: "internship",
  requirementFiles: "supporting documents",
  resumeDocumentId: "resume",
  sharingAcknowledged: "sharing acknowledgment",
  step: "application step",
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
    const message = "The resume is larger than 5 MB.";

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
    uploadStoredFile({
      bytes: read.file.bytes,
      contentType: declaredType,
      key: storageKey,
    })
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
    await runServerEffect(deleteStoredFile(storageKey));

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
    ? [
        ...library.value.resumes,
        ...library.value.endorsements,
        ...library.value.others,
      ].find((document) => document.id === uploaded.value.documentId)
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

const optionalText = (formData: FormData, key: string) => {
  const value = formText(formData, key);

  return value.length === 0 ? undefined : value;
};

const requirementFilesFrom = (formData: FormData) => {
  const files: Record<string, string> = {};

  for (const [name, value] of formData.entries()) {
    if (name.startsWith("requirementFile:") && !(value instanceof File)) {
      const trimmed = value.trim();

      if (trimmed.length > 0) {
        files[name.slice("requirementFile:".length)] = trimmed;
      }
    }
  }

  return Object.keys(files).length === 0 ? undefined : files;
};

export const saveDraftAction = async ({ locals, request }: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const postingId = formText(formData, "postingId");
  const coverNote = formText(formData, "coverNote");
  const stepText = formText(formData, "step", "1");
  let step: 1 | 2 | 3 = 1;

  if (stepText === "2") {
    step = 2;
  } else if (stepText === "3") {
    step = 3;
  }

  const candidate = {
    branchId: optionalText(formData, "branchId"),
    coverNote,
    endorsementDocumentId: optionalText(formData, "endorsementDocumentId"),
    postingId,
    requirementFiles: requirementFilesFrom(formData),
    resumeDocumentId: optionalText(formData, "resumeDocumentId"),
    step,
  };

  const decoded = await decodeWith(saveApplicationDraftSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    saveStudentApplicationDraft({
      actor,
      ...decoded.value,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  return { draft: result.value, ok: true };
};

export const discardDraftAction = async ({ locals, request }: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const candidate = { postingId: formText(formData, "postingId") };
  const decoded = await decodeWith(discardApplicationDraftSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    discardStudentApplicationDraft({
      actor,
      postingId: decoded.value.postingId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  return { ok: true };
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
    branchId: optionalText(formData, "branchId"),
    consent,
    coverNote: formText(formData, "coverNote"),
    endorsementDocumentId: optionalText(formData, "endorsementDocumentId"),
    postingId,
    requirementFiles: requirementFilesFrom(formData),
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
      branchId: decoded.value.branchId,
      consent: true,
      coverNote: decoded.value.coverNote ?? null,
      endorsementDocumentId: decoded.value.endorsementDocumentId ?? null,
      postingId,
      requirementFiles: decoded.value.requirementFiles,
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
