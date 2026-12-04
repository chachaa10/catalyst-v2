export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_POLICY_MESSAGE =
  "Use at least 8 characters with one number and one symbol.";

export type PasswordRequirementId = "length" | "number" | "symbol";

export interface PasswordRequirement {
  id: PasswordRequirementId;
  label: string;
  met: boolean;
}

export const passwordRequirements = (value: string) =>
  [
    {
      id: "length",
      label: "At least 8 characters",
      met:
        value.length >= PASSWORD_MIN_LENGTH &&
        value.length <= PASSWORD_MAX_LENGTH,
    },
    {
      id: "number",
      label: "At least one number (0-9)",
      met: /[0-9]/u.test(value),
    },
    {
      id: "symbol",
      label: "At least one symbol (!@#$%^&*)",
      met: /[^A-Za-z0-9\s]/u.test(value),
    },
  ] satisfies PasswordRequirement[];

export const passwordScore = (value: string) =>
  passwordRequirements(value).filter((requirement) => requirement.met).length;

export const isPasswordValid = (value: string) => passwordScore(value) === 3;

const TEMPORARY_PASSWORD_LOWER = "abcdefghjkmnpqrstuvwxyz";
const TEMPORARY_PASSWORD_UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ";
const TEMPORARY_PASSWORD_DIGITS = "23456789";
const TEMPORARY_PASSWORD_SYMBOLS = "!@#$%^&*";

const TEMPORARY_PASSWORD_ALL =
  TEMPORARY_PASSWORD_LOWER +
  TEMPORARY_PASSWORD_UPPER +
  TEMPORARY_PASSWORD_DIGITS +
  TEMPORARY_PASSWORD_SYMBOLS;

const pickAlphabet = (alphabet: string, values: Uint32Array, index: number) => {
  const slot = values[index] ?? 0;
  const letter = alphabet[slot % alphabet.length];

  return letter ?? "a";
};

export const generateTemporaryPassword = (length = 12) => {
  const size = Math.max(length, PASSWORD_MIN_LENGTH);
  const values = new Uint32Array(size * 2);
  globalThis.crypto.getRandomValues(values);

  const chars: string[] = [
    pickAlphabet(TEMPORARY_PASSWORD_DIGITS, values, 0),
    pickAlphabet(TEMPORARY_PASSWORD_SYMBOLS, values, 1),
  ];

  if (size >= 4) {
    chars.push(
      pickAlphabet(TEMPORARY_PASSWORD_LOWER, values, 2),
      pickAlphabet(TEMPORARY_PASSWORD_UPPER, values, 3)
    );

    for (let index = 4; index < size; index += 1) {
      chars.push(pickAlphabet(TEMPORARY_PASSWORD_ALL, values, index));
    }
  } else {
    for (let index = 2; index < size; index += 1) {
      chars.push(pickAlphabet(TEMPORARY_PASSWORD_ALL, values, index));
    }
  }

  for (let index = chars.length - 1; index > 0; index -= 1) {
    const random = values[size + index] ?? 0;
    const swap = random % (index + 1);
    const current = chars[index] ?? "a";
    const other = chars[swap] ?? "a";
    chars[index] = other;
    chars[swap] = current;
  }

  return chars.join("");
};
