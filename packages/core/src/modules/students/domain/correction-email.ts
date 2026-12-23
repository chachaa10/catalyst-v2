import { createHash, randomBytes } from "node:crypto";

export const correctionEmailIdentifierPrefix = "account-correction-email:";
export const correctionEmailTokenTtlMs = 86_400_000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/u;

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
