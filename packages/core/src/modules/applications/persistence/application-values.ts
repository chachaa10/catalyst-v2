import type { Prisma } from "@catalyst-v2/db/generated";
import { Predicate } from "effect";

type JsonInput = Prisma.JsonValue | null | undefined;

const asRecord = (value: JsonInput) =>
  (Predicate.isObject(value) ? value : {}) satisfies Prisma.JsonObject;

export const dateOnly = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

export const metadataOf = (value: JsonInput) => {
  if (!Predicate.isObject(value)) {
    return null;
  }

  const result: Prisma.JsonObject = {};

  for (const [key, entry] of Object.entries(value)) {
    if (key !== "outcome") {
      result[key] = entry;
    }
  }

  return result;
};

export const stringField = (record: Prisma.JsonObject | null, key: string) => {
  const value = record?.[key];

  return Predicate.isString(value) ? value : null;
};

export const numberField = (record: Prisma.JsonObject | null, key: string) => {
  const value = record?.[key];

  return Predicate.isNumber(value) ? value : null;
};

export const nestedRecord = (record: Prisma.JsonObject | null, key: string) =>
  asRecord(record?.[key]);
