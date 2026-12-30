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
  listMoaProposals,
  moaProposalKindSchema,
  readPlacementWorkSummary,
  submitMoaProposal,
} from "@catalyst-v2/core/ojt-records";
import type {
  MoaProposalListRow,
  MoaProposalRow,
} from "@catalyst-v2/core/ojt-records";
import { listOjtTemplates } from "@catalyst-v2/core/placements";
import { Effect, Schema } from "effect";

import type {
  MoaPageRead,
  MoaProposalKindKey,
  MoaProposalStatusKey,
  MoaProposalView,
  MoaSubmittedFeedback,
  MoaTemplateView,
} from "#lib/features/student/work/moa/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import {
  deleteStoredFile,
  removeStoredFileOnFailure,
} from "#lib/server/storage-cleanup.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import { failureOf, trimmedTextOf } from "./form.server.ts";

export type MoaOutcome<T> =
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

const kindLabelOf = (kind: MoaProposalKindKey) =>
  kind === "company_terms"
    ? "Company-authored MOA terms"
    : "Revision to school MOA terms";

const statusLabelOf = (status: MoaProposalStatusKey) => {
  if (status === "approved") {
    return "Approved by adviser";
  }

  if (status === "rejected") {
    return "Rejected by adviser";
  }

  return "Non-covering draft · awaiting review";
};

const fullProposalRows = (rows: readonly MoaProposalListRow[]) =>
  rows.filter((row): row is MoaProposalRow => "terms" in row);

const mapProposal = (row: MoaProposalRow, index: number) =>
  ({
    agreementReference: row.agreementReference,
    createdAt: row.createdAt,
    documentFileName: null,
    key: `${row.createdAt}|${index}`,
    kindKey: row.kind,
    kindLabel: kindLabelOf(row.kind),
    nonCovering: true,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt,
    reviewedByName: row.reviewedByName,
    statusKey: row.status,
    statusLabel: statusLabelOf(row.status),
    terms: row.terms,
  }) satisfies MoaProposalView;

interface TemplateRow {
  readonly document: { readonly fileName: string };
  readonly kind: string;
  readonly label: string;
  readonly variant?: string | null;
  readonly version: number;
}

const templateFrom = (rows: readonly TemplateRow[]) => {
  const row = rows.find(
    (candidate) => candidate.kind === "memorandum_of_agreement"
  );

  if (row === undefined) {
    return null;
  }

  return {
    fileName: row.document.fileName,
    href: "/student/templates/file/memorandum_of_agreement",
    label: row.label,
    version: row.version,
  } satisfies MoaTemplateView;
};

const closedPlacementStatuses = new Set([
  "completed",
  "cancelled",
  "terminated",
]);

export const readMoaPage = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const [proposalsResult, summaryResult, templatesResult] = await Promise.all([
    runServerEffect(
      listMoaProposals({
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
    runServerEffect(listOjtTemplates({ actor: input.actor })),
  ]);

  if (!proposalsResult.ok) {
    const failure = diagnose(proposalsResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies MoaPageRead;
    }

    return { kind: "error", message: failure.message } satisfies MoaPageRead;
  }

  if (!summaryResult.ok) {
    const failure = diagnose(summaryResult.error);

    if (failure.code === "NOT_FOUND") {
      return { kind: "not_found" } satisfies MoaPageRead;
    }

    return { kind: "error", message: failure.message } satisfies MoaPageRead;
  }

  let template: MoaTemplateView | null = null;

  if (templatesResult.ok) {
    template = templateFrom(templatesResult.value);
  } else {
    const failure = diagnose(templatesResult.error);

    if (failure.code !== "NOT_FOUND") {
      return { kind: "error", message: failure.message } satisfies MoaPageRead;
    }
  }

  const summary = summaryResult.value;
  const closed = closedPlacementStatuses.has(summary.placement.status);

  return {
    kind: "ready",
    value: {
      canSubmit: !closed,
      companyName: summary.placement.companyName,
      positionTitle: summary.placement.positionTitle,
      proposals: fullProposalRows(proposalsResult.value).map(mapProposal),
      template,
    },
  } satisfies MoaPageRead;
};

const optionalTrimmed = (formData: FormData, name: string) => {
  const value = trimmedTextOf(formData, name);

  return value.length > 0 ? value : undefined;
};

const moaFormSchema = Schema.Struct({
  agreementReference: Schema.optional(
    Schema.String.pipe(
      Schema.check(
        Schema.isTrimmed(),
        Schema.isMaxLength(160, {
          message: "Keep the agreement reference to 160 characters.",
        })
      )
    )
  ),
  kind: moaProposalKindSchema,
  terms: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(10, {
        message: "Describe the proposed terms in 10 characters or more.",
      }),
      Schema.isMaxLength(4000, {
        message: "Keep the proposed terms to 4000 characters or fewer.",
      })
    )
  ),
});

const labels = {
  agreementFile: "supporting agreement file",
  agreementReference: "agreement reference",
  kind: "proposal type",
  terms: "proposed terms",
};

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

const fileFailure = (message: string, field = "agreementFile") =>
  ({
    failure: {
      error: message,
      fieldErrors: { [field]: message },
      intent: "submit",
    },
    ok: false,
    status: 400,
  }) satisfies MoaOutcome<MoaSubmittedFeedback>;

const newFileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

const storeMoaDocument = Effect.fn("web.storeMoaDocument")(
  function* storeMoaDocument(input: {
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
      type: "moa",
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
        type: "moa",
      })
    );

    return { documentId: recorded.id, storageKey: input.storageKey };
  }
);

const detectedMimeType = (bytes: Uint8Array, declaredType: string) => {
  const detected = detectFileType(bytes);

  return detected === declaredType ? detected : null;
};

export const submitMoaFromForm = async (input: {
  actor: Actor;
  formData: FormData;
  placementId: string;
}) => {
  const agreementReference = optionalTrimmed(
    input.formData,
    "agreementReference"
  );

  const raw = {
    kind: trimmedTextOf(input.formData, "kind"),
    terms: trimmedTextOf(input.formData, "terms"),
    ...(agreementReference === undefined ? undefined : { agreementReference }),
  };

  const decoded = await runServerEffect(
    Schema.decodeUnknownEffect(moaFormSchema, { errors: "all" })(raw)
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
    } satisfies MoaOutcome<MoaSubmittedFeedback>;
  }

  const fileValue = input.formData.get("agreementFile");
  let uploaded: { documentId: string; storageKey: string } | null = null;

  if (fileValue instanceof File && fileValue.size > 0) {
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    const declaredType = fileValue.type.toLowerCase();

    const [uploadProblem] = checkUpload({
      declaredType,
      sizeBytes: bytes.byteLength,
      type: "moa",
    }).codes;

    if (uploadProblem !== undefined) {
      return fileFailure(uploadProblemMessageOf(uploadProblem));
    }

    if (detectedMimeType(bytes, declaredType) === null) {
      return fileFailure(
        "Upload the supporting agreement as a PDF, JPG, or PNG file that matches its type."
      );
    }

    const storedResult = await runServerEffect(
      storeMoaDocument({
        actor: input.actor,
        bytes,
        declaredType,
        fileName: fileValue.name,
        placementId: input.placementId,
        sizeBytes: bytes.byteLength,
        storageKey: newFileKey(),
      })
    );

    if (!storedResult.ok) {
      const failure = withFieldErrors(
        storedResult.error,
        "submit",
        "agreementFile"
      );

      return {
        failure: failure.failure,
        ok: false,
        status: failure.status,
      } satisfies MoaOutcome<MoaSubmittedFeedback>;
    }

    uploaded = storedResult.value;
  }

  const result = await runServerEffect(
    submitMoaProposal({
      actor: input.actor,
      ...(decoded.value.agreementReference === undefined
        ? undefined
        : { agreementReference: decoded.value.agreementReference }),
      ...(uploaded === null ? undefined : { documentId: uploaded.documentId }),
      kind: decoded.value.kind,
      placementId: input.placementId,
      terms: decoded.value.terms,
    })
  );

  if (!result.ok) {
    if (uploaded !== null) {
      await runServerEffect(deleteStoredFile(uploaded.storageKey));
    }

    const failure = withFieldErrors(result.error, "submit");

    return {
      failure: failure.failure,
      ok: false,
      status: failure.status,
    } satisfies MoaOutcome<MoaSubmittedFeedback>;
  }

  const kindLabel = kindLabelOf(decoded.value.kind);

  return {
    ok: true,
    value: {
      kindLabel,
      text: `Submitted ${kindLabel.toLowerCase()} for adviser review. This proposal is a non-covering draft. It grants no attendance, recording access or official credit until your adviser reviews it and confirms notarized MOA coverage.`,
      title: "MOA proposal submitted — non-covering draft",
    },
  } satisfies MoaOutcome<MoaSubmittedFeedback>;
};
