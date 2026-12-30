import { createHash } from "node:crypto";

import { describe, expect, it } from "vite-plus/test";

import {
  correctionEmailIdentifierFor,
  correctionEmailIdentifierPrefix,
  correctionEmailTokenTtlMs,
  createCorrectionEmailVerification,
  isCorrectionEmailToken,
  parseStudentEmailChangeVerification,
  studentEmailChangeVerificationPrefix,
  studentEmailChangeVerificationValue,
} from "./correction-email";

describe("correction email verification tokens", () => {
  it("creates a 32-byte base64url token with a 24 hour expiry and hashed identifier", () => {
    const now = new Date("2026-06-01T12:00:00.000Z");

    const issued = createCorrectionEmailVerification({
      email: "new-owner@test.local",
      now,
      requestId: "42",
    });

    expect({
      createdAt: issued.record.createdAt,
      email: issued.verification.email,
      expiresAt: issued.record.expiresAt.toISOString(),
      identifier: issued.record.identifier,
      identifierPrefix: correctionEmailIdentifierPrefix,
      recordExpiresAt: issued.verification.expiresAt,
      token: issued.verification.token,
      tokenLength: issued.verification.token.length,
      tokenPattern: isCorrectionEmailToken(issued.verification.token),
      ttl: correctionEmailTokenTtlMs,
      value: issued.record.value,
    }).toStrictEqual({
      createdAt: now,
      email: "new-owner@test.local",
      expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
      identifier: `account-correction-email:${createHash("sha256")
        .update(issued.verification.token)
        .digest("hex")}`,
      identifierPrefix: "account-correction-email:",
      recordExpiresAt: "2026-06-02T12:00:00.000Z",
      token: issued.verification.token,
      tokenLength: 43,
      tokenPattern: true,
      ttl: 86_400_000,
      value: "42",
    });
  });

  it("round-trips a direct student email change marker", () => {
    const value = studentEmailChangeVerificationValue({
      email: "owner+tag@test.local",
      userId: "42",
    });

    expect({
      parsed: parseStudentEmailChangeVerification(value),
      prefix: studentEmailChangeVerificationPrefix,
      rejectsNumeric: parseStudentEmailChangeVerification("42"),
      rejectsOther: parseStudentEmailChangeVerification(
        "student-email-change:not-numeric:a@test.local"
      ),
      startsWithPrefix: value.startsWith(`student-email-change:42:`),
    }).toStrictEqual({
      parsed: { email: "owner+tag@test.local", userId: "42" },
      prefix: "student-email-change:",
      rejectsNumeric: null,
      rejectsOther: null,
      startsWithPrefix: true,
    });
  });

  it("rejects malformed tokens and hashes distinct tokens distinctly", () => {
    const first = createCorrectionEmailVerification({
      email: "first@test.local",
      now: new Date("2026-06-01T12:00:00.000Z"),
      requestId: "1",
    });

    const second = createCorrectionEmailVerification({
      email: "second@test.local",
      now: new Date("2026-06-01T12:00:00.000Z"),
      requestId: "1",
    });

    expect({
      different:
        correctionEmailIdentifierFor(first.verification.token) !==
        correctionEmailIdentifierFor(second.verification.token),
      hashed:
        correctionEmailIdentifierFor(first.verification.token) ===
        `account-correction-email:${createHash("sha256")
          .update(first.verification.token)
          .digest("hex")}`,
      rejectsEmpty: isCorrectionEmailToken(""),
      rejectsShort: isCorrectionEmailToken("short-token"),
      rejectsSymbols: isCorrectionEmailToken(`${"a".repeat(42)}+`),
    }).toStrictEqual({
      different: true,
      hashed: true,
      rejectsEmpty: false,
      rejectsShort: false,
      rejectsSymbols: false,
    });
  });
});
