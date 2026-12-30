import { createHash, randomBytes } from "node:crypto";

export const correctionEmailIdentifierPrefix = "account-correction-email:";
export const correctionEmailTokenTtlMs = 86_400_000;
export const studentEmailChangeVerificationPrefix = "student-email-change:";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/u;
const numericUserPattern = /^[0-9]+$/u;

export interface StudentEmailChangeVerification {
  readonly email: string;
  readonly userId: string;
}

export const studentEmailChangeVerificationValue = (input: {
  email: string;
  userId: string;
}) =>
  `${studentEmailChangeVerificationPrefix}${input.userId}:${Buffer.from(
    input.email,
    "utf-8"
  ).toString("base64url")}`;

export const parseStudentEmailChangeVerification = (value: string) => {
  if (!value.startsWith(studentEmailChangeVerificationPrefix)) {
    return null;
  }

  const rest = value.slice(studentEmailChangeVerificationPrefix.length);
  const separator = rest.indexOf(":");

  if (separator <= 0) {
    return null;
  }

  const userId = rest.slice(0, separator);

  if (!numericUserPattern.test(userId)) {
    return null;
  }

  const encodedEmail = rest.slice(separator + 1);

  if (encodedEmail.length === 0) {
    return null;
  }

  const email = Buffer.from(encodedEmail, "base64url")
    .toString("utf-8")
    .trim()
    .toLowerCase();

  return email.length === 0 ? null : { email, userId };
};

export interface CorrectionEmailVerification {
  readonly email: string;
  readonly expiresAt: string;
  readonly token: string;
}

export const isCorrectionEmailToken = (value: string) =>
  tokenPattern.test(value);

export const correctionEmailIdentifierFor = (token: string) =>
  `${correctionEmailIdentifierPrefix}${createHash("sha256").update(token).digest("hex")}`;

export const createCorrectionEmailVerification = (input: {
  email: string;
  now: Date;
  requestId: string;
}) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(input.now.getTime() + correctionEmailTokenTtlMs);

  return {
    record: {
      createdAt: input.now,
      expiresAt,
      identifier: correctionEmailIdentifierFor(token),
      value: input.requestId,
    },
    verification: {
      email: input.email,
      expiresAt: expiresAt.toISOString(),
      token,
    } satisfies CorrectionEmailVerification,
  };
};
