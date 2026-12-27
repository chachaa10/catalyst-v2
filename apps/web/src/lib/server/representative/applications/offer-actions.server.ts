import { randomUUID } from "node:crypto";

import {
  decideOfferExtension,
  decideOfferExtensionSchema,
  reissueOffer,
  reissueOfferSchema,
  sendOffer,
  sendOfferSchema,
  withdrawOffer,
  withdrawOfferSchema,
} from "@catalyst-v2/core/applications";
import {
  checkUpload,
  detectFileType,
  recordUpload,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import { fail } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Schema } from "effect";

import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { deleteStoredFile } from "#lib/server/storage-cleanup.server.ts";
import { readFormFile } from "#lib/server/student/recruitment/shared/upload.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

type ActionInput = Pick<RequestEvent, "locals" | "params" | "request">;

const labels = {
  alternateBranchAcknowledged: "alternate location consent",
  approvedDeadline: "approved deadline",
  branchId: "workplace",
  companyPdfDocumentId: "company PDF",
  decision: "decision",
  file: "company PDF",
  offerId: "offer",
  reason: "reason",
  requestId: "extension request",
  requestedUntil: "requested deadline",
  responseDeadline: "response deadline",
  senderNote: "note",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value;
};

const optionalText = (value: string) => {
  const trimmed = value.trim();

  return trimmed.length === 0 ? undefined : trimmed;
};

const manilaDeadlineTextFor = (value: string) => {
  const trimmed = value.trim();

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(trimmed)) {
    return `${trimmed}:00+08:00`;
  }

  return trimmed;
};

const failureResponse = (cause: unknown) => {
  const failure = diagnose(cause, labels);

  if (failure.status === undefined || failure.status >= 500) {
    console.error(cause);
  }

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ok: false,
  });
};

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

const safeUploadFileName = (name: string) => {
  const base = name.split(/[/\\]/u).at(-1)?.trim() ?? "";

  return base.length === 0 ? null : base.slice(0, 200);
};

const uploadCompanyPdf = async (input: {
  actor: Awaited<ReturnType<typeof loadRoleHome>>["actor"];
  applicationId: string;
  formData: FormData;
}) => {
  const value = input.formData.get("companyPdf");

  if (!(value instanceof File) || value.size === 0) {
    return { ok: true as const, documentId: undefined };
  }

  const read = await readFormFile(input.formData, "companyPdf");

  if (!read.ok) {
    return {
      ok: false as const,
      response: fail(400, {
        error: read.message,
        fieldErrors: { file: read.message },
        ok: false,
      }),
    };
  }

  const declaredType = read.file.contentType.toLowerCase();

  const [problem] = checkUpload({
    declaredType,
    sizeBytes: read.file.sizeBytes,
    type: "company_pdf",
  }).codes;

  if (problem !== undefined) {
    const message = uploadProblemMessageOf(problem);

    return {
      ok: false as const,
      response: fail(400, {
        error: message,
        fieldErrors: { file: message },
        ok: false,
      }),
    };
  }

  if (
    detectFileType(read.file.bytes) !== declaredType ||
    read.file.bytes.byteLength !== read.file.sizeBytes
  ) {
    const message = "The file bytes do not match the declared type or size.";

    return {
      ok: false as const,
      response: fail(400, {
        error: message,
        fieldErrors: { file: message },
        ok: false,
      }),
    };
  }

  const fileName = safeUploadFileName(read.file.fileName);

  if (fileName === null) {
    const message = "The upload does not hold a file name.";

    return {
      ok: false as const,
      response: fail(400, {
        error: message,
        fieldErrors: { file: message },
        ok: false,
      }),
    };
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

    return {
      ok: false as const,
      response: fail(failure.status ?? 503, {
        error: failure.message,
        fieldErrors: { file: failure.message },
        ok: false,
      }),
    };
  }

  const uploaded = await runServerEffect(
    recordUpload({
      actor: input.actor,
      declaredType,
      fileName,
      ownerId: input.applicationId,
      ownerType: "application",
      sizeBytes: read.file.sizeBytes,
      storageKey,
      type: "company_pdf",
    })
  );

  if (!uploaded.ok) {
    await runServerEffect(deleteStoredFile(storageKey));

    return {
      ok: false as const,
      response: failureResponse(uploaded.error),
    };
  }

  return { ok: true as const, documentId: uploaded.value.id };
};

const parseOfferFields = (formData: FormData) => {
  const deadlineValue = formText(formData, "responseDeadline");

  const deadlineText =
    deadlineValue.trim().length === 0
      ? undefined
      : manilaDeadlineTextFor(deadlineValue);

  return {
    branchId: optionalText(formText(formData, "branchId")),
    responseDeadline: deadlineText,
    senderNote: optionalText(formText(formData, "senderNote")),
  };
};

export const issueOfferAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const applicationId = event.params.application ?? "";
  const fields = parseOfferFields(formData);

  const uploaded = await uploadCompanyPdf({
    actor,
    applicationId,
    formData,
  });

  if (!uploaded.ok) {
    return uploaded.response;
  }

  const decoded = await runServerEffect(
    Schema.decodeEffect(sendOfferSchema, { errors: "all" })({
      applicationId,
      branchId: fields.branchId,
      companyPdfDocumentId: uploaded.documentId,
      responseDeadline: fields.responseDeadline,
      senderNote: fields.senderNote,
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    sendOffer({
      actor,
      applicationId: decoded.value.applicationId,
      branchId: decoded.value.branchId ?? null,
      companyPdfDocumentId: decoded.value.companyPdfDocumentId ?? null,
      responseDeadline: decoded.value.responseDeadline ?? null,
      senderNote: decoded.value.senderNote ?? null,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  const { offer } = result.value;

  return {
    message: `Sent offer version ${offer.versionNo} with response deadline ${formatPhilippineDateTime(offer.responseDeadline)}. The student can view the issued terms and letter.${offer.targetWarning?.exceedsTarget === true ? ` Warning: ${offer.targetWarning.projectedTotal} offers and confirmations exceed the branch target of ${offer.targetWarning.target}.` : ""}`,
    ok: true,
  };
};

export const reissueOfferAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const applicationId = event.params.application ?? "";
  const fields = parseOfferFields(formData);

  const uploaded = await uploadCompanyPdf({
    actor,
    applicationId,
    formData,
  });

  if (!uploaded.ok) {
    return uploaded.response;
  }

  const decoded = await runServerEffect(
    Schema.decodeEffect(reissueOfferSchema, { errors: "all" })({
      branchId: fields.branchId,
      companyPdfDocumentId: uploaded.documentId,
      offerId: formText(formData, "offerId"),
      reason: optionalText(formText(formData, "reason")),
      responseDeadline: fields.responseDeadline,
      senderNote: fields.senderNote,
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    reissueOffer({
      actor,
      branchId: decoded.value.branchId ?? null,
      companyPdfDocumentId: decoded.value.companyPdfDocumentId ?? null,
      offerId: decoded.value.offerId,
      reason: decoded.value.reason ?? null,
      responseDeadline: decoded.value.responseDeadline ?? null,
      senderNote: decoded.value.senderNote ?? null,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  const { offer } = result.value;

  return {
    message: `Reissued the offer as version ${offer.versionNo} with deadline ${formatPhilippineDateTime(offer.responseDeadline)}. The earlier offer and outcome stay in history.`,
    ok: true,
  };
};

export const withdrawOfferAction = async (event: ActionInput) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();

  const decoded = await runServerEffect(
    Schema.decodeEffect(withdrawOfferSchema, { errors: "all" })({
      offerId: formText(formData, "offerId"),
      reason: formText(formData, "reason"),
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    withdrawOffer({
      actor,
      offerId: decoded.value.offerId,
      reason: decoded.value.reason,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  return {
    message: `Withdrew the offer with reason: ${decoded.value.reason}. The student keeps the record and pending reminders were removed.`,
    ok: true,
  };
};

export const decideOfferExtensionAction = async (
  event: ActionInput,
  decision: "approve" | "deny"
) => {
  const { actor } = await loadRoleHome(
    event.locals.session,
    "company_representative"
  );

  const formData = await event.request.formData();
  const approvedValue = formText(formData, "approvedDeadline");

  const approvedDeadline =
    approvedValue.trim().length === 0
      ? undefined
      : manilaDeadlineTextFor(approvedValue);

  const reason = optionalText(formText(formData, "reason"));

  const decoded = await runServerEffect(
    Schema.decodeEffect(decideOfferExtensionSchema, { errors: "all" })({
      approvedDeadline,
      decision,
      reason,
      requestId: formText(formData, "requestId"),
    })
  );

  if (!decoded.ok) {
    return failureResponse(decoded.error);
  }

  const result = await runServerEffect(
    decideOfferExtension({
      actor,
      approvedDeadline: decoded.value.approvedDeadline ?? null,
      decision: decoded.value.decision,
      reason: decoded.value.reason ?? null,
      requestId: decoded.value.requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  const { offer, request } = result.value;

  return {
    message:
      decision === "approve"
        ? `Approved extension request ${request.id}. The response deadline is now ${formatPhilippineDateTime(offer.responseDeadline)} and reminders were recalculated.`
        : `Declined extension request ${request.id}. The response deadline remains ${formatPhilippineDateTime(offer.responseDeadline)}.`,
    ok: true,
  };
};
