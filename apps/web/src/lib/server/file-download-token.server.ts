import { createHmac, timingSafeEqual } from "node:crypto";

import { Result, Schema } from "effect";

const tokenVersion = "v1";
const maxTokenLength = 4096;

const fileDownloadGrantSchema = Schema.Struct({
  contentType: Schema.String,
  expiresAt: Schema.Finite,
  fileName: Schema.String,
  inline: Schema.Boolean,
  key: Schema.String,
  role: Schema.optional(Schema.String),
  userId: Schema.optional(Schema.String),
});

export type FileDownloadGrant = typeof fileDownloadGrantSchema.Type;

export interface FileDownloadGrantInput {
  readonly contentType: string;
  readonly expiresInSeconds: number;
  readonly fileName: string;
  readonly inline: boolean;
  readonly key: string;
  readonly role?: string;
  readonly userId?: string;
}

export type FileDownloadGrantFailure = "expired" | "invalid";

const signatureOf = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

export const signFileDownloadGrant = (
  input: FileDownloadGrantInput,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
) => {
  const payload: FileDownloadGrant = {
    contentType: input.contentType,
    expiresAt: nowSeconds + input.expiresInSeconds,
    fileName: input.fileName,
    inline: input.inline,
    key: input.key,
    ...(input.userId === undefined ? {} : { userId: input.userId }),
    ...(input.role === undefined ? {} : { role: input.role }),
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );

  const signedPart = `${tokenVersion}.${encoded}`;

  return `${signedPart}.${signatureOf(signedPart, secret)}`;
};

const fileDownloadGrantJsonSchema = Schema.fromJsonString(
  fileDownloadGrantSchema
);

export const verifyFileDownloadGrant = (
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
) => {
  if (token.length === 0 || token.length > maxTokenLength) {
    return Result.fail("invalid");
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    return Result.fail("invalid");
  }

  const [version, encoded, signature] = parts;

  if (
    version !== tokenVersion ||
    encoded === undefined ||
    encoded.length === 0 ||
    signature === undefined ||
    signature.length === 0
  ) {
    return Result.fail("invalid");
  }

  const expected = Buffer.from(
    signatureOf(`${tokenVersion}.${encoded}`, secret),
    "utf-8"
  );

  const actual = Buffer.from(signature, "utf-8");

  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return Result.fail("invalid");
  }

  const json = Buffer.from(encoded, "base64url").toString("utf-8");

  const decoded = Schema.decodeResult(fileDownloadGrantJsonSchema)(json);

  if (Result.isFailure(decoded)) {
    return Result.fail("invalid");
  }

  const grant = decoded.success;

  if (
    grant.contentType.length === 0 ||
    grant.fileName.length === 0 ||
    grant.key.length === 0
  ) {
    return Result.fail("invalid");
  }

  if (
    (grant.userId !== undefined && grant.userId.length === 0) ||
    (grant.userId !== undefined &&
      (grant.role === undefined || grant.role.length === 0)) ||
    (grant.userId === undefined &&
      grant.role !== undefined &&
      grant.role.length === 0)
  ) {
    return Result.fail("invalid");
  }

  if (grant.expiresAt <= nowSeconds) {
    return Result.fail("expired");
  }

  return Result.succeed(grant);
};
