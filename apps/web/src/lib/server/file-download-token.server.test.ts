import { Result } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  signFileDownloadGrant,
  verifyFileDownloadGrant,
} from "./file-download-token.server";

const secret = "test-secret-with-at-least-thirty-two-chars";

const input = {
  contentType: "application/pdf",
  expiresInSeconds: 300,
  fileName: "weekly report.pdf",
  inline: true,
  key: "files/2026/12/abc",
};

describe("file download grant token", () => {
  it("verifies a freshly signed grant", () => {
    const token = signFileDownloadGrant(input, secret, 1000);

    expect(verifyFileDownloadGrant(token, secret, 1000)).toStrictEqual(
      Result.succeed({
        contentType: "application/pdf",
        expiresAt: 1300,
        fileName: "weekly report.pdf",
        inline: true,
        key: "files/2026/12/abc",
      })
    );
  });

  it("rejects a token after it expires", () => {
    const token = signFileDownloadGrant(input, secret, 1000);

    expect(verifyFileDownloadGrant(token, secret, 1301)).toStrictEqual(
      Result.fail("expired")
    );
  });

  it("rejects a token signed with another secret", () => {
    const token = signFileDownloadGrant(
      input,
      "another-secret-value-123456789012",
      1000
    );

    expect(verifyFileDownloadGrant(token, secret, 1000)).toStrictEqual(
      Result.fail("invalid")
    );
  });

  it("rejects a tampered payload", () => {
    const token = signFileDownloadGrant(input, secret, 1000);
    const [version, payload, signature] = token.split(".");
    const tamperedPayload = `${payload?.slice(0, -1)}x`;

    expect(
      verifyFileDownloadGrant(
        `${version}.${tamperedPayload}.${signature}`,
        secret,
        1000
      )
    ).toStrictEqual(Result.fail("invalid"));
  });

  it("rejects malformed tokens", () => {
    expect(verifyFileDownloadGrant("", secret, 1000)).toStrictEqual(
      Result.fail("invalid")
    );
    expect(verifyFileDownloadGrant("v1.abc", secret, 1000)).toStrictEqual(
      Result.fail("invalid")
    );
  });
});
