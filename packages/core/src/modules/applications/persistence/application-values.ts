import { Predicate } from "effect";

type JsonInput = unknown | null | undefined;

const asRecord = (value: JsonInput) =>
  (Predicate.isObject(value) ? value : {}) satisfies Record<string, unknown>;

export const dateOnly = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

export const metadataOf = (value: JsonInput) => {
  if (!Predicate.isObject(value)) {
    return null;
  }

  const result: Record<string, unknown> = {};

  for (const [key, entry] of Object.entries(value)) {
    if (key !== "outcome") {
      result[key] = entry;
    }
  }

  return result;
};

export const stringField = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  return Predicate.isString(value) ? value : null;
};

export const numberField = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  return Predicate.isNumber(value) ? value : null;
};

export const nestedRecord = (
  record: Record<string, unknown> | null,
  key: string
) => asRecord(record?.[key]);
