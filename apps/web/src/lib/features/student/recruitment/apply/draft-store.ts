import {
  isActionRecord,
  isString,
  parseActionJson,
} from "#lib/action-payload.ts";
import type { ActionValue } from "#lib/action-payload.ts";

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

const isStepValue = (value: unknown): value is ApplyDraftStep =>
  value === 1 || value === 2 || value === 3;

const documentId = (value: ActionValue | undefined) =>
  isString(value) && value.length > 0 ? value : null;

const parseDraft = (raw: string) => {
  const parsed = parseActionJson(raw);

  if (!isActionRecord(parsed)) {
    return null;
  }

  const { step } = parsed;

  if (!isStepValue(step)) {
    return null;
  }

  const { companyName } = parsed;
  const { coverNote } = parsed;
  const { postingSlug } = parsed;
  const { role } = parsed;
  const { updatedAt } = parsed;

  if (
    !isString(companyName) ||
    !isString(coverNote) ||
    !isString(postingSlug) ||
    !isString(role) ||
    !isString(updatedAt)
  ) {
    return null;
  }

  return {
    companyName,
    coverNote,
    endorsementDocumentId: documentId(parsed["endorsementDocumentId"]),
    postingSlug,
    resumeDocumentId: documentId(parsed["resumeDocumentId"]),
    role,
    step,
    updatedAt,
  } satisfies ApplyDraft;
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

const parseStoredDraft = (raw: string | null) => {
  if (raw === null) {
    return null;
  }

  const draft = parseDraft(raw);

  return draft;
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

    const draft = parseStoredDraft(localStorage.getItem(key));

    if (draft !== null) {
      drafts.push(draft);
    }
  }

  return drafts.toSorted((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  );
};
