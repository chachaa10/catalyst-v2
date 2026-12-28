import { randomUUID } from "node:crypto";

import {
  authorizePrivateUpload,
  checkUpload,
  detectFileType,
  recordCheckedUpload,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOvertimeAuthorizations,
  readPlacementWorkSummary,
  submitOvertimeAuthorization,
} from "@catalyst-v2/core/ojt-records";
import type { OvertimeAuthorizationRow } from "@catalyst-v2/core/ojt-records";
import { Effect, Schema } from "effect";

import {
  formatStudentDate,
  formatStudentMinutes,
} from "#lib/features/student/format.ts";
import type {
  OvertimeAuthorizationView,
  OvertimePageRead,
  OvertimeStatusKey,
  OvertimeSubmittedFeedback,
} from "#lib/features/student/work/overtime/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  deleteStoredFile,
  removeStoredFileOnFailure,
} from "#lib/server/storage-cleanup.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import { failureOf, trimmedTextOf } from "./form.server.ts";

export type OvertimeOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly failure: {
        readonly error: string;
        readonly fieldErrors?: Record<string, string>;
        readonly intent: string;
      };
      readonly ok: false;
      readonly status: number;
    };

const labels = {
  conditions: "conditions or limits",
  coveredFrom: "coverage start date",
  coveredUntil: "coverage end date",
  maxMinutes: "maximum overtime minutes",
  signedFile: "signed overtime letter",
};

const statusKeyOf = (status: string) => {
  if (status === "approved") {
    return "approved" satisfies OvertimeStatusKey;
  }

  if (status === "denied") {
    return "denied" satisfies OvertimeStatusKey;
  }

  return "pending" satisfies OvertimeStatusKey;
};

const statusLabelOf = (status: OvertimeStatusKey) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "denied") {
    return "Denied";
  }

  return "Pending adviser review";
};

const mapAuthorization = (row: OvertimeAuthorizationRow, index: number) => {
  const statusKey = statusKeyOf(row.status);

  return {
    conditions: row.conditions,
    coveredFrom: row.coveredFrom,
    coveredUntil: row.coveredUntil,
    decidedAt: row.decidedAt,
    decidedByName: row.decidedByName,
    decisionReason: row.decisionReason,
    documentFileName: row.documentFileName,
    key: `${row.submittedAt}|${row.coveredFrom}|${index}`,
    maxMinutes: row.maxMinutes,
    statusKey,
    statusLabel: statusLabelOf(statusKey),
    submittedAt: row.submittedAt,
  } satisfies OvertimeAuthorizationView;
};

const closedPlacementStatuses = new Set([
  "completed",
  "cancelled",
  "terminated",
]);

export const readOvertimePage = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const [listResult, summaryResult] = await Promise.all([
    runServerEffect(
      listOvertimeAuthorizations({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      readPlacementWorkSummary({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
  ]);

  if (!listResult.ok) {
    const failure = diagnose(listResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies OvertimePageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies OvertimePageRead;
  }

  if (!summaryResult.ok) {
    const failure = diagnose(summaryResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies OvertimePageRead;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies OvertimePageRead;
  }

  const { placement } = summaryResult.value;
  const closed = closedPlacementStatuses.has(placement.status);

  return {
    kind: "ready",
    value: {
      authorizations: listResult.value.map(mapAuthorization),
      blockedReason: closed
        ? "This placement is closed. Overtime letters are read-only."
        : null,
      canSubmit: !closed,
      companyName: placement.companyName,
      positionTitle: placement.positionTitle,
      submissionKey: randomUUID(),
    },
  } satisfies OvertimePageRead;
};

const optionalTrimmed = (formData: FormData, name: string) => {
  const value = trimmedTextOf(formData, name);

  return value.length > 0 ? value : undefined;
};

const dateOnlyString = Schema.String.pipe(
  Schema.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1, { message: "Choose a valid date." }),
    Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u, {
      message: "Choose a valid date.",
    })
  )
);

const overtimeFormSchema = Schema.Struct({
  conditions: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMaxLength(1000, {
          message: "Keep the conditions to 1000 characters.",
        })
      )
    )
  ),
  coveredFrom: dateOnlyString,
  coveredUntil: Schema.optional(dateOnlyString),
  idempotencyKey: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMinLength(1),
        Schema.isMaxLength(120)
      )
    )
  ),
  maxMinutes: Schema.optional(
    Schema.NumberFromString.pipe(
      Schema.check(
        Schema.isInt({
          message: "Enter whole minutes for the overtime limit.",
        }),
        Schema.isGreaterThan(0, {
          message: "Enter a whole-minute overtime limit greater than zero.",
        })
      )
    )
  ),
});

const withFieldErrors = (
  cause: unknown,
  intent: string,
  fallbackField?: string
) => {
  const failure = failureOf(cause, intent, labels);
  const existingFields = failure.failure.fieldErrors ?? {};

  const fieldErrors =
    Object.keys(existingFields).length > 0 || fallbackField === undefined
      ? existingFields
      : { [fallbackField]: failure.failure.error };

  return {
    failure: {
      ...failure.failure,
      ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : undefined),
    },
    status: failure.status,
  };
};

const fileFailure = (message: string, field = "signedFile") =>
  ({
    failure: {
      error: message,
      fieldErrors: { [field]: message },
      intent: "submit",
    },
    ok: false,
    status: 400,
  }) satisfies OvertimeOutcome<OvertimeSubmittedFeedback>;

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

const storeOvertimeLetter = Effect.fn("web.storeOvertimeLetter")(
  function* storeOvertimeLetter(input: {
    actor: Actor;
    bytes: Uint8Array;
    declaredType: string;
    fileName: string;
    placementId: string;
    sizeBytes: number;
    storageKey: string;
  }) {
    const ownerId = yield* authorizePrivateUpload({
      actor: input.actor,
      ownerId: input.placementId,
      ownerType: "placement",
      type: "other",
    });

    yield* uploadStoredFile({
      bytes: input.bytes,
      contentType: input.declaredType,
      key: input.storageKey,
    });

    const recorded = yield* removeStoredFileOnFailure(
      input.storageKey,
      recordCheckedUpload({
        actor: input.actor,
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        ownerId,
        ownerType: "placement",
        scanStatus: "clean",
        sizeBytes: input.sizeBytes,
        storageKey: input.storageKey,
        type: "other",
      })
    );

    return { documentId: recorded.id, storageKey: input.storageKey };
  }
);

const submittedText = (payload: {
  coveredFrom: string;
  coveredUntil?: string | undefined;
  maxMinutes?: number | undefined;
}) => {
  const range =
    payload.coveredUntil === undefined
      ? `from ${formatStudentDate(payload.coveredFrom)} with no fixed end date`
      : `from ${formatStudentDate(payload.coveredFrom)} to ${formatStudentDate(payload.coveredUntil)}`;

  const limit =
    payload.maxMinutes === undefined
      ? "No separate minute limit was stated."
      : `The stated limit is ${formatStudentMinutes(payload.maxMinutes)}.`;

  return `Submitted the signed overtime letter covering ${range}. ${limit} The letter is pending adviser review. Pending excess time stays uncredited until your adviser decides.`;
};

type SignedFileRead =
  | {
      readonly ok: true;
      readonly bytes: Uint8Array;
      readonly fileName: string;
    }
  | {
      readonly ok: false;
      readonly outcome: OvertimeOutcome<OvertimeSubmittedFeedback>;
    };

const readSignedFile = async (formData: FormData) => {
  const fileValue = formData.get("signedFile");

  if (!(fileValue instanceof File) || fileValue.size === 0) {
    return {
      ok: false,
      outcome: fileFailure("Choose the signed overtime letter PDF."),
    } satisfies SignedFileRead;
  }

  const bytes = new Uint8Array(await fileValue.arrayBuffer());
  const declaredType = "application/pdf";

  const [uploadProblem] = checkUpload({
    declaredType,
    sizeBytes: bytes.byteLength,
    type: "other",
  }).codes;

  if (uploadProblem !== undefined) {
    return {
      ok: false,
      outcome: fileFailure(uploadProblemMessageOf(uploadProblem)),
    } satisfies SignedFileRead;
  }

  if (detectFileType(bytes) !== declaredType) {
    return {
      ok: false,
      outcome: fileFailure(
        "Upload the signed overtime letter as a PDF. The file must start with a PDF header."
      ),
    } satisfies SignedFileRead;
  }

  return { ok: true, bytes, fileName: fileValue.name } satisfies SignedFileRead;
};

const rawForm = (formData: FormData) => {
  const conditions = optionalTrimmed(formData, "conditions");
  const coveredUntil = optionalTrimmed(formData, "coveredUntil");
  const maxMinutes = optionalTrimmed(formData, "maxMinutes");
  const idempotencyKey = optionalTrimmed(formData, "idempotencyKey");

  return {
    coveredFrom: trimmedTextOf(formData, "coveredFrom"),
    ...(conditions === undefined ? undefined : { conditions }),
    ...(coveredUntil === undefined ? undefined : { coveredUntil }),
    ...(idempotencyKey === undefined ? undefined : { idempotencyKey }),
    ...(maxMinutes === undefined ? undefined : { maxMinutes }),
  };
};

export const submitOvertimeFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  placementId: string;
}) => {
  const decoded = await runServerEffect(
    Schema.decodeEffect(overtimeFormSchema, { errors: "all" })(
      rawForm(input.formData)
    )
  );

  if (!decoded.ok) {
    const failure = failureOf(decoded.error, "submit", labels);

    return {
      failure: {
        error: failure.failure.error,
        fieldErrors: failure.failure.fieldErrors ?? {},
        intent: "submit",
      },
      ok: false,
      status: failure.status,
    } satisfies OvertimeOutcome<OvertimeSubmittedFeedback>;
  }

  const signedFile = await readSignedFile(input.formData);

  if (!signedFile.ok) {
    return signedFile.outcome;
  }

  const storageKey = newFileKey();

  const uploaded = await runServerEffect(
    storeOvertimeLetter({
      actor: input.actor,
      bytes: signedFile.bytes,
      declaredType: "application/pdf",
      fileName: signedFile.fileName,
      placementId: input.placementId,
      sizeBytes: signedFile.bytes.byteLength,
      storageKey,
    })
  );

  if (!uploaded.ok) {
    const failure = withFieldErrors(uploaded.error, "submit", "signedFile");

    return {
      failure: failure.failure,
      ok: false,
      status: failure.status,
    } satisfies OvertimeOutcome<OvertimeSubmittedFeedback>;
  }

  const result = await runServerEffect(
    submitOvertimeAuthorization({
      actor: input.actor,
      ...(decoded.value.conditions === undefined
        ? undefined
        : { conditions: decoded.value.conditions }),
      coveredFrom: decoded.value.coveredFrom,
      ...(decoded.value.coveredUntil === undefined
        ? undefined
        : { coveredUntil: decoded.value.coveredUntil }),
      documentId: uploaded.value.documentId,
      ...(decoded.value.idempotencyKey === undefined
        ? undefined
        : { idempotencyKey: decoded.value.idempotencyKey }),
      ...(decoded.value.maxMinutes === undefined
        ? undefined
        : { maxMinutes: decoded.value.maxMinutes }),
      placementId: input.placementId,
    })
  );

  if (!result.ok) {
    await runServerEffect(deleteStoredFile(uploaded.value.storageKey));

    const failure = withFieldErrors(result.error, "submit");

    return {
      failure: failure.failure,
      ok: false,
      status: failure.status,
    } satisfies OvertimeOutcome<OvertimeSubmittedFeedback>;
  }

  if (result.value.documentId !== uploaded.value.documentId) {
    await runServerEffect(deleteStoredFile(uploaded.value.storageKey));
  }

  return {
    ok: true,
    value: {
      coveredFrom: decoded.value.coveredFrom,
      coveredUntil: decoded.value.coveredUntil ?? null,
      maxMinutes: decoded.value.maxMinutes ?? null,
      text: submittedText(decoded.value),
      title: "Overtime letter submitted",
    },
  } satisfies OvertimeOutcome<OvertimeSubmittedFeedback>;
};
