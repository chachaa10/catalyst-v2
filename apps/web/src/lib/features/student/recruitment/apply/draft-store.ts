import { Option, Schema } from "effect";

export type ApplyDraftStep = 1 | 2 | 3;

export interface ApplyDraft {
  companyName: string;
  coverNote: string;
  endorsementDocumentId: string | null;
  postingSlug: string;
  resumeDocumentId: string | null;
  role: string;
  step: ApplyDraftStep;
  updatedAt: string;
}

const storagePrefix = (ownerKey: string) => `catalyst:apply-draft:${ownerKey}:`;

const draftKey = (ownerKey: string, postingSlug: string) =>
  `${storagePrefix(ownerKey)}${postingSlug}`;

const draftRecordSchema = Schema.Struct({
  companyName: Schema.String,
  coverNote: Schema.String,
  endorsementDocumentId: Schema.optional(Schema.Json),
  postingSlug: Schema.String,
  resumeDocumentId: Schema.optional(Schema.Json),
  role: Schema.String,
  step: Schema.Literals([1, 2, 3]),
  updatedAt: Schema.String,
});

const storedDraftSchema = Schema.fromJsonString(draftRecordSchema);

const nonEmptyStringSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1))
);

const parseDraft = (raw: string) => {
  const decoded = Schema.decodeOption(storedDraftSchema)(raw);

  if (Option.isNone(decoded)) {
    return null;
  }

  const record = decoded.value;

  const draft: ApplyDraft = {
    companyName: record.companyName,
    coverNote: record.coverNote,
    endorsementDocumentId: Option.getOrNull(
      Schema.decodeUnknownOption(nonEmptyStringSchema)(
        record.endorsementDocumentId
      )
    ),
    postingSlug: record.postingSlug,
    resumeDocumentId: Option.getOrNull(
      Schema.decodeUnknownOption(nonEmptyStringSchema)(record.resumeDocumentId)
    ),
    role: record.role,
    step: record.step,
    updatedAt: record.updatedAt,
  };

  return draft;
};

export const readApplyDraft = (ownerKey: string, postingSlug: string) => {
  if (typeof localStorage === "undefined") {
    return null;
  }

  const raw = localStorage.getItem(draftKey(ownerKey, postingSlug));

  if (raw === null) {
    return null;
  }

  const draft = parseDraft(raw);

  return draft !== null && draft.postingSlug === postingSlug ? draft : null;
};

export const writeApplyDraft = (ownerKey: string, draft: ApplyDraft) => {
  if (typeof localStorage === "undefined") {
    return;
  }

  localStorage.setItem(
    draftKey(ownerKey, draft.postingSlug),
    JSON.stringify(draft)
  );
};

export const clearApplyDraft = (ownerKey: string, postingSlug: string) => {
  if (typeof localStorage === "undefined") {
    return;
  }

  localStorage.removeItem(draftKey(ownerKey, postingSlug));
};

export const listApplyDrafts = (ownerKey: string) => {
  if (typeof localStorage === "undefined") {
    return [];
  }

  const prefix = storagePrefix(ownerKey);
  const drafts: ApplyDraft[] = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);

    if (key === null || !key.startsWith(prefix)) {
      continue;
    }

    const raw = localStorage.getItem(key);

    if (raw === null) {
      continue;
    }

    const draft = parseDraft(raw);

    if (draft !== null) {
      drafts.push(draft);
    }
  }

  return drafts.toSorted((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  );
};
