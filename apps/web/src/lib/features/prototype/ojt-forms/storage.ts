import { Result, Schema } from "effect";

import { defaultOjtForm, formById, ojtForms } from "./catalog.ts";
import type { FormMeta } from "./meta.ts";
import { initialMeta } from "./meta.ts";
import type { FormValues } from "./schema.ts";

const STORAGE_KEY = "catalyst:prototype:ojt-forms:v2";

const UploadedSchema = Schema.Struct({
  fieldCount: Schema.Finite,
  fileName: Schema.String,
  kind: Schema.Literals(["generated", "scan"]),
  pageCount: Schema.Finite,
  size: Schema.Finite,
  uploadedAt: Schema.String,
});

const MetaSchema = Schema.Struct({
  downloadedAt: Schema.optional(Schema.String),
  status: Schema.Literals(["downloaded", "draft", "uploaded"]),
  uploaded: Schema.optional(UploadedSchema),
});

const StoredSchema = Schema.Struct({
  activeId: Schema.String,
  metaByForm: Schema.Record(Schema.String, MetaSchema),
  valuesByForm: Schema.Record(
    Schema.String,
    Schema.Record(Schema.String, Schema.String)
  ),
  version: Schema.Finite,
});

type StoredMeta = Schema.Schema.Type<typeof MetaSchema>;

export interface StoredState {
  activeId: string;
  metaByForm: Record<string, FormMeta>;
  valuesByForm: Record<string, FormValues>;
}

const normalizeMeta = (meta: StoredMeta) => {
  const normalized: FormMeta = { status: meta.status };

  if (meta.downloadedAt !== undefined) {
    normalized.downloadedAt = meta.downloadedAt;
  }

  if (meta.status === "uploaded" && meta.uploaded !== undefined) {
    normalized.uploaded = { ...meta.uploaded };
  }

  if (normalized.status === "uploaded" && normalized.uploaded === undefined) {
    normalized.status =
      normalized.downloadedAt === undefined ? "draft" : "downloaded";
  }

  return normalized;
};

export const loadStoredState = (samples: ReadonlyMap<string, FormValues>) => {
  let raw: string | null;

  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }

  if (raw === null) {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  const decoded = Schema.decodeUnknownResult(StoredSchema)(parsed);

  if (Result.isFailure(decoded)) {
    return null;
  }

  const stored = decoded.success;
  const valuesByForm: Record<string, FormValues> = {};
  const metaByForm: Record<string, FormMeta> = {};

  for (const form of ojtForms) {
    valuesByForm[form.id] = {
      ...samples.get(form.id),
      ...stored.valuesByForm[form.id],
    };
    metaByForm[form.id] = normalizeMeta(
      stored.metaByForm[form.id] ?? initialMeta()
    );
  }

  const activeId =
    formById(stored.activeId) === undefined
      ? defaultOjtForm.id
      : stored.activeId;

  return { activeId, metaByForm, valuesByForm };
};

export const saveStoredState = (state: StoredState) => {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, version: 1 })
    );

    return true;
  } catch {
    return false;
  }
};

export const clearStoredState = () => {
  try {
    window.localStorage.removeItem(STORAGE_KEY);

    return true;
  } catch {
    return false;
  }
};
