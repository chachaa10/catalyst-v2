import { Predicate, Schema } from "effect";

type JsonInput = Schema.Json | undefined;

const asRecord = (value: JsonInput) =>
  Schema.is(Schema.JsonObject)(value) ? value : {};

export const dateOnly = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

export const metadataOf = (value: JsonInput) => {
  if (!Schema.is(Schema.JsonObject)(value)) {
    return null;
  }

  const result: Record<string, Schema.Json> = {};

  for (const [key, entry] of Object.entries(value)) {
    if (key !== "outcome") {
      result[key] = entry;
    }
  }

  return result;
};

export const stringField = (record: Schema.JsonObject | null, key: string) => {
  const value = record?.[key];

  return Predicate.isString(value) ? value : null;
};

export const numberField = (record: Schema.JsonObject | null, key: string) => {
  const value = record?.[key];

  return Predicate.isNumber(value) ? value : null;
};

export const nestedRecord = (record: Schema.JsonObject | null, key: string) =>
  asRecord(record?.[key]);
