import { randomBytes, randomUUID } from "node:crypto";

const DAY_IN_MS = 86_400_000;

const ASCII = /[\u0300-\u036F]/gu;
const SEPARATORS = /[^a-z0-9]+/gu;
const EDGES = /^-+|-+$/gu;
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

export const newId = () => randomUUID();

/**
 * The readable URL key of a seeded record. The runtime builds the same shape in
 * `packages/core/src/shared/keys.ts`. The seed keeps its own copy because the
 * database package must not depend on the core package.
 */
export const slugify = (text: string, maxLength = 48): string => {
  const slug = text
    .normalize("NFKD")
    .replaceAll(ASCII, "")
    .toLowerCase()
    .replaceAll(SEPARATORS, "-")
    .replaceAll(EDGES, "")
    .slice(0, maxLength)
    .replaceAll(EDGES, "");
  return slug.length > 0 ? slug : "record";
};

/** The first record keeps the plain key, and a later one takes a number. */
export const numberedKey = (base: string, position: number): string =>
  position === 1 ? base : `${base}-${position}`;

/** A short stable key for a record that has no name to read. */
export const shortKey = (prefix: string, length = 6): string => {
  const bytes = randomBytes(length);
  let code = "";
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `${prefix}-${code}`;
};

export const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_IN_MS);

export const startOfUtcDay = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

export const startOfUtcWeek = (date: Date) => {
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return startOfUtcDay(addDays(date, offset));
};

export const getOrThrow = <T>(map: Map<string, T>, key: string): T => {
  const value = map.get(key);

  if (value === undefined) {
    throw new Error(`Seed reference is missing: ${key}`);
  }

  return value;
};

export const getAt = <T>(items: readonly T[], index: number): T => {
  const item = items[index];

  if (item === undefined) {
    throw new Error(`Seed item is missing at index: ${index}`);
  }

  return item;
};

export const quoteIdentifier = (identifier: string) =>
  `"${identifier.replaceAll('"', '""')}"`;
