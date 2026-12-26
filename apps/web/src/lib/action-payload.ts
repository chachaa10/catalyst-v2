export type ActionPrimitive = boolean | null | number | string;

export type ActionValue =
  | ActionPrimitive
  | ActionRecord
  | readonly ActionValue[];

export interface ActionRecord {
  readonly [key: string]: ActionValue | undefined;
}

export const isActionRecord = (value: unknown): value is ActionRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isActionRecordValue = (
  value: ActionValue | undefined
): value is ActionRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isString = (value: ActionValue | undefined): value is string =>
  typeof value === "string";

export const isNumber = (value: ActionValue | undefined): value is number =>
  typeof value === "number";

export const isBoolean = (value: ActionValue | undefined): value is boolean =>
  typeof value === "boolean";

export const isActionArray = (
  value: ActionValue | undefined
): value is readonly ActionValue[] => Array.isArray(value);

export const actionStringOf = (value: ActionValue | undefined) =>
  isString(value) ? value : "";

export const parseActionJson = (raw: string) => {
  try {
    const parsed: unknown = JSON.parse(raw);

    return isActionValue(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const isActionValue = (value: unknown): value is ActionValue => {
  if (
    value === null ||
    isStringValue(value) ||
    isNumberValue(value) ||
    isBooleanValue(value)
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isActionValue);
  }

  if (!isActionRecord(value)) {
    return false;
  }

  return Object.values(value).every(
    (entry) => entry === undefined || isActionValue(entry)
  );
};

const isStringValue = (value: unknown): value is string =>
  typeof value === "string";

const isNumberValue = (value: unknown): value is number =>
  typeof value === "number";

const isBooleanValue = (value: unknown): value is boolean =>
  typeof value === "boolean";

export const actionErrorOf = (data: ActionRecord | undefined) => {
  const value = data?.["error"];

  return isString(value) ? value : undefined;
};

export const actionFieldErrorsOf = (data: ActionRecord | undefined) => {
  const raw = data?.["fieldErrors"];

  if (!isActionRecord(raw)) {
    return {};
  }

  const entries: [string, string][] = [];

  for (const [key, value] of Object.entries(raw)) {
    if (isString(value)) {
      entries.push([key, value]);
    }
  }

  return Object.fromEntries(entries);
};

export const actionFieldErrorOf = (
  data: ActionRecord | undefined,
  field: string
) => {
  const errors = actionFieldErrorsOf(data);

  return errors[field];
};

export const actionDataOf = (payload: ActionRecord | undefined) => {
  const data = payload?.["data"];

  return isActionRecord(data) ? data : payload;
};

export const actionDidSucceed = (payload: ActionRecord | undefined) =>
  payload === undefined || payload["type"] === "success";

export interface InboxSendSuccessPayload {
  readonly attachmentCount: number;
  readonly createdAt: string;
  readonly duplicate: boolean;
  readonly messageId: string;
  readonly text: string;
  readonly title: string;
}

export const inboxSendSuccessOf = (data: ActionRecord | undefined) => {
  const sent = data?.["sent"];

  if (!isActionRecord(sent)) {
    return null;
  }

  const { attachmentCount } = sent;
  const { createdAt } = sent;
  const { duplicate } = sent;
  const { messageId } = sent;
  const { text } = sent;
  const { title } = sent;

  if (
    !isNumber(attachmentCount) ||
    !isString(createdAt) ||
    !isBoolean(duplicate) ||
    !isString(messageId) ||
    !isString(text) ||
    !isString(title)
  ) {
    return null;
  }

  const result: InboxSendSuccessPayload = {
    attachmentCount,
    createdAt,
    duplicate,
    messageId,
    text,
    title,
  };

  return result;
};

export interface UploadedDocumentPayload {
  readonly fileName: string;
  readonly id: string;
  readonly isProfileResume: boolean;
  readonly sizeBytes: number;
  readonly type: "endorsement_letter" | "other" | "resume";
  readonly uploadedAt: string;
}

export const uploadedDocumentOf = (data: ActionRecord | undefined) => {
  const document = data?.["document"];

  if (!isActionRecord(document)) {
    return null;
  }

  const { fileName } = document;
  const { id } = document;
  const { isProfileResume } = document;
  const { sizeBytes } = document;
  const { type } = document;
  const { uploadedAt } = document;

  if (
    !isString(fileName) ||
    !isString(id) ||
    !isBoolean(isProfileResume) ||
    !isNumber(sizeBytes) ||
    (type !== "resume" && type !== "endorsement_letter" && type !== "other") ||
    !isString(uploadedAt)
  ) {
    return null;
  }

  const result: UploadedDocumentPayload = {
    fileName,
    id,
    isProfileResume,
    sizeBytes,
    type,
    uploadedAt,
  };

  return result;
};

export const bookmarkSavedOf = (data: ActionRecord | undefined) => {
  const bookmark = data?.["bookmark"];

  if (!isActionRecord(bookmark)) {
    return null;
  }

  const { saved } = bookmark;

  return isBoolean(saved) ? saved : null;
};

type DuplicateReason =
  | "address"
  | "contact_email"
  | "contact_phone"
  | "email_domain"
  | "name";

const isDuplicateReason = (
  value: ActionValue | undefined
): value is DuplicateReason =>
  value === "address" ||
  value === "contact_email" ||
  value === "contact_phone" ||
  value === "email_domain" ||
  value === "name";

export interface DuplicateMatchPayload {
  readonly address: string;
  readonly companyId: string;
  readonly industry: string;
  readonly reasons: readonly DuplicateReason[];
  readonly registeredName: string;
}

const duplicateMatchOf = (value: ActionValue | undefined) => {
  if (!isActionRecordValue(value)) {
    return null;
  }

  const { address } = value;
  const { companyId } = value;
  const { industry } = value;
  const { reasons } = value;
  const { registeredName } = value;

  if (
    !isString(address) ||
    !isString(companyId) ||
    !isString(industry) ||
    !isActionArray(reasons) ||
    reasons.some((reason) => !isDuplicateReason(reason)) ||
    !isString(registeredName)
  ) {
    return null;
  }

  const parsedReasons: DuplicateReason[] = [];

  for (const reason of reasons) {
    if (isDuplicateReason(reason)) {
      parsedReasons.push(reason);
    }
  }

  const result: DuplicateMatchPayload = {
    address,
    companyId,
    industry,
    reasons: parsedReasons,
    registeredName,
  };

  return result;
};

export const duplicateMatchesOf = (data: ActionRecord | undefined) => {
  const raw = data?.["duplicateMatches"];

  if (!isActionArray(raw)) {
    return [];
  }

  const matches: DuplicateMatchPayload[] = [];

  for (const value of raw) {
    const match = duplicateMatchOf(value);

    if (match !== null) {
      matches.push(match);
    }
  }

  return matches;
};
