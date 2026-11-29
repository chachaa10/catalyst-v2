/**
 * A readable key that a URL can carry.
 *
 * A key is written once, when the record is created, and it never changes
 * afterwards. A person can then read the address bar, and a link that was
 * shared or printed keeps working after someone edits a name or a title.
 */
import { randomBytes } from "node:crypto";

const ASCII = /[\u0300-\u036F]/gu;
const SEPARATORS = /[^a-z0-9]+/gu;
const EDGES = /^-+|-+$/gu;

/**
 * A lower case key built from readable words.
 * `MetroCare Health Group` becomes `metrocare-health-group`.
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

/** Crockford base32 without the letters that read as a digit. */
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/**
 * A short key for a record that has no name to read, such as a work queue
 * request. `rr-7f3k2a` is stable, short, and safe in a URL.
 */
export const shortKey = (prefix: string, length = 6): string => {
  const bytes = randomBytes(length);
  let code = "";
  for (const byte of bytes) {
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `${prefix}-${code}`;
};

/**
 * The readable key of one record. The first record keeps the plain key and a
 * later record with the same words takes a number, so two records never share
 * a key.
 */
export const numberedKey = (base: string, position: number): string =>
  position === 1 ? base : `${base}-${position}`;

/**
 * The first free key. The plain key wins, then `base-2`, `base-3`, and so on.
 * The caller passes the keys that are already in use.
 */
export const freeKey = (base: string, taken: readonly string[]): string => {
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
