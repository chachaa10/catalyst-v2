import { randomBytes } from "node:crypto";

const ASCII = /[\u0300-\u036F]/gu;
const SEPARATORS = /[^a-z0-9]+/gu;
const EDGES = /^-+|-+$/gu;

export const slugify = (text: string, maxLength = 48) => {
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

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

export const shortKey = (prefix: string, length = 6) => {
  const bytes = randomBytes(length);
  let code = "";

  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }

  return `${prefix}-${code}`;
};

export const numberedKey = (base: string, position: number) =>
  position === 1 ? base : `${base}-${position}`;

export const freeKey = (base: string, taken: readonly string[]) => {
  const used = new Set(taken);

  if (!used.has(base)) {
    return base;
  }

  for (let position = 2; ; position += 1) {
    const candidate = `${base}-${position}`;

    if (!used.has(candidate)) {
      return candidate;
    }
  }
};

const NUMERIC_ID = /^\d+$/u;

export const isNumericId = (value: string) => NUMERIC_ID.test(value);

export const toBigIntId = (value: string | null | undefined) => {
  if (value === null || value === undefined || !isNumericId(value)) {
    return null;
  }

  return BigInt(value);
};
