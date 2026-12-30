import { Result, Schema } from "effect";

import { formById, ojtForms } from "./catalog.ts";
import type { FormValues } from "./schema.ts";

export interface UploadedPdfAnalysis {
  fieldCount: number;
  fileName: string;
  formId: string | null;
  kind: "generated" | "scan";
  pageCount: number;
}

const SNAPSHOT_MARKER = "CATALYST_OJT_SNAPSHOT:";

const SnapshotSchema = Schema.Struct({
  values: Schema.Record(Schema.String, Schema.String),
});

const emptyValues: () => FormValues = () => ({});

const formIdFromMetadata = (doc: {
  getKeywords: () => string | undefined;
  getSubject: () => string | undefined;
}) => {
  const subject = doc.getSubject() ?? "";

  const subjectMatch = /CATALYST_OJT_FORM:(?<formId>[a-z0-9-]+):v\d+/u.exec(
    subject
  );

  if (subjectMatch?.groups?.["formId"] !== undefined) {
    return subjectMatch.groups["formId"];
  }

  const keywords = doc.getKeywords() ?? "";

  const keywordMatch = /(?:^|\s)ojt-form:(?<formId>[a-z0-9-]+)(?:\s|$)/u.exec(
    keywords
  );

  return keywordMatch?.groups?.["formId"] ?? null;
};

const formIdFromFields = (fields: { getName: () => string }[]) => {
  for (const field of fields) {
    const match = /^cojt_(?<formId>[a-z0-9-]+)__/u.exec(field.getName());
    const formId = match?.groups?.["formId"];

    if (formId !== undefined && ojtForms.some((form) => form.id === formId)) {
      return formId;
    }
  }

  return null;
};

const readSnapshot = (doc: { getKeywords: () => string | undefined }) => {
  const keywords = doc.getKeywords() ?? "";
  const markerIndex = keywords.indexOf(SNAPSHOT_MARKER);

  if (markerIndex === -1) {
    return { found: false, values: emptyValues() };
  }

  const raw = keywords.slice(markerIndex + SNAPSHOT_MARKER.length);

  try {
    const parsed: unknown = JSON.parse(raw);
    const result = Schema.decodeUnknownResult(SnapshotSchema)(parsed);

    if (Result.isSuccess(result)) {
      return { found: true, values: { ...result.success.values } };
    }
  } catch {
    return { found: true, values: emptyValues() };
  }

  return { found: true, values: emptyValues() };
};

export const analyzeUploadedPdf: (
  bytes: Uint8Array,
  fileName: string
) => Promise<UploadedPdfAnalysis> = async (bytes, fileName) => {
  const { PDFDocument } = await import("pdf-lib");
  let doc;

  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch {
    throw new Error(
      "This file is not a readable PDF. Export it again as PDF and retry."
    );
  }

  const pageCount = doc.getPageCount();
  let fields: { getName: () => string }[] = [];

  try {
    fields = doc.getForm().getFields();
  } catch {
    fields = [];
  }

  const formId = formIdFromMetadata(doc) ?? formIdFromFields(fields);
  const form = formId === null ? undefined : formById(formId);

  if (form === undefined) {
    return {
      fieldCount: 0,
      fileName,
      formId: null,
      kind: "scan",
      pageCount,
    };
  }

  const snapshot = readSnapshot(doc);
  const generated = snapshot.found || fields.length > 0;

  if (!generated) {
    return {
      fieldCount: 0,
      fileName,
      formId: form.id,
      kind: "scan",
      pageCount,
    };
  }

  return {
    fieldCount: snapshot.found
      ? Object.keys(snapshot.values).length
      : fields.length,
    fileName,
    formId: form.id,
    kind: "generated",
    pageCount,
  };
};
